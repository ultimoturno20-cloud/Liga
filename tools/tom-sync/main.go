// Último Turno – TOM: sube solo el torneo de TOM a liga.ultimoturno.app.
//
// Vigila la carpeta donde TOM guarda los torneos (.tdf). Cada vez que TOM guarda,
// lee el archivo (sin modificarlo nunca) y lo manda a la web con el código del local.
package main

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	defaultServer = "https://liga.ultimoturno.app"
	pollEvery     = 3 * time.Second
	recentWindow  = 6 * time.Hour // al abrir, sube los torneos guardados en las últimas 6 horas
	maxDepth      = 4
	maxFileBytes  = 3 << 20
)

var version = "1.0.0"

type config struct {
	Server string `json:"server"`
	Token  string `json:"token"`
	Folder string `json:"folder"`
}

type fileState struct {
	mod      time.Time
	size     int64
	stable   int       // cuántas vueltas seguidas sin cambios
	sentHash [32]byte  // último contenido aceptado (o descartado) por la web
	retryAt  time.Time // si falló, cuándo reintentar
	pending  bool
}

var in = bufio.NewReader(os.Stdin)

func main() {
	setupConsole()
	server := flag.String("servidor", "", "dirección de la web (para pruebas)")
	reset := flag.Bool("reconfigurar", false, "volver a pedir el código y la carpeta")
	once := flag.Bool("una-vez", false, "subir lo que haya y salir (para pruebas)")
	flag.Parse()

	fmt.Printf("==============================================\n")
	fmt.Printf("  Último Turno – subida automática desde TOM\n")
	fmt.Printf("  versión %s\n", version)
	fmt.Printf("==============================================\n\n")

	cfgPath := configPath()
	cfg := loadConfig(cfgPath)
	if *server != "" {
		cfg.Server = strings.TrimRight(*server, "/")
	}
	if cfg.Server == "" {
		cfg.Server = defaultServer
	}
	if *reset {
		cfg.Token, cfg.Folder = "", ""
	}

	client := &http.Client{Timeout: 60 * time.Second}

	label := ""
	for {
		if cfg.Token == "" {
			cfg.Token = askToken()
		}
		l, err := checkToken(client, cfg)
		if err == nil {
			label = l
			break
		}
		var unauth errUnauthorized
		if errors.As(err, &unauth) {
			fmt.Printf("\n✗ %s\n  Generá uno nuevo en el Panel → PC del local.\n\n", unauth.msg)
			cfg.Token = ""
			continue
		}
		fmt.Printf("✗ No me pude conectar con %s (%v).\n  Reviso de nuevo en 15 segundos…\n", cfg.Server, err)
		time.Sleep(15 * time.Second)
	}
	if cfg.Folder == "" || !isDir(cfg.Folder) {
		cfg.Folder = askFolder()
	}
	saveConfig(cfgPath, cfg)

	fmt.Printf("\n✓ Conectado como «%s».\n", label)
	fmt.Printf("✓ Vigilando: %s\n\n", cfg.Folder)
	fmt.Printf("Dejá esta ventana abierta mientras dure el torneo (podés minimizarla).\n")
	fmt.Printf("Cada vez que TOM guarde, el torneo se actualiza solo en la web.\n\n")

	watch(client, &cfg, *once)
}

// ---------- vigilancia ----------

func watch(client *http.Client, cfg *config, once bool) {
	start := time.Now()
	files := map[string]*fileState{}
	first := true
	iter := 0
	for {
		seen := map[string]bool{}
		for _, p := range scan(cfg.Folder) {
			seen[p] = true
			info, err := os.Stat(p)
			if err != nil {
				continue
			}
			st, ok := files[p]
			if !ok {
				st = &fileState{mod: info.ModTime(), size: info.Size()}
				files[p] = st
				// Al arrancar solo interesan los torneos recientes; los nuevos, siempre.
				st.pending = !first || info.ModTime().After(start.Add(-recentWindow))
				continue
			}
			if !info.ModTime().Equal(st.mod) || info.Size() != st.size {
				st.mod, st.size, st.stable, st.pending = info.ModTime(), info.Size(), 0, true
				continue
			}
			st.stable++
		}
		for p := range files {
			if !seen[p] {
				delete(files, p)
			}
		}

		// Sube en orden: el más reciente al final.
		paths := make([]string, 0, len(files))
		for p, st := range files {
			if st.pending && st.stable >= 1 && time.Now().After(st.retryAt) {
				paths = append(paths, p)
			}
		}
		sort.Slice(paths, func(i, j int) bool { return files[paths[i]].mod.Before(files[paths[j]].mod) })
		for _, p := range paths {
			upload(client, cfg, p, files[p])
		}

		first = false
		if once {
			iter++
			busy := false
			for _, st := range files {
				busy = busy || st.pending
			}
			if (!busy && iter >= 2) || iter >= 20 {
				return
			}
		}
		time.Sleep(pollEvery)
	}
}

func scan(root string) []string {
	var out []string
	base := strings.Count(filepath.Clean(root), string(os.PathSeparator))
	filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			if d != nil && d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if d.IsDir() {
			name := d.Name()
			if p != root && (strings.HasPrefix(name, ".") || strings.EqualFold(name, "node_modules")) {
				return fs.SkipDir
			}
			if strings.Count(filepath.Clean(p), string(os.PathSeparator))-base >= maxDepth {
				return fs.SkipDir
			}
			return nil
		}
		if strings.EqualFold(filepath.Ext(p), ".tdf") {
			out = append(out, p)
		}
		return nil
	})
	return out
}

// readOnly abre el archivo solo para lectura: el programa nunca escribe en los archivos de TOM.
func readOnly(p string) ([]byte, error) {
	f, err := os.Open(p)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(io.LimitReader(f, maxFileBytes+1))
}

type syncReply struct {
	OK      bool   `json:"ok"`
	Skipped bool   `json:"skipped"`
	Message string `json:"message"`
	Error   string `json:"error"`
	Round   int    `json:"round"`
	Created int    `json:"created"`
	Updated int    `json:"updated"`
	Pending int    `json:"pending"`
	Sent    int    `json:"sent"`
	Event   *struct {
		Number int    `json:"number"`
		League string `json:"league"`
	} `json:"event"`
}

func upload(client *http.Client, cfg *config, p string, st *fileState) {
	name := filepath.Base(p)
	data, err := readOnly(p)
	if err != nil {
		// TOM puede estar guardando justo ahora: se reintenta en la próxima vuelta.
		st.retryAt = time.Now().Add(pollEvery)
		return
	}
	if len(data) > maxFileBytes {
		logf("✗ %s: el archivo es demasiado grande, lo salteo.", name)
		st.pending = false
		return
	}
	if !bytes.Contains(data, []byte("<tournament")) {
		st.retryAt = time.Now().Add(pollEvery) // a medio guardar
		return
	}
	h := sha256.Sum256(data)
	if h == st.sentHash {
		st.pending = false
		return
	}

	req, _ := http.NewRequest(http.MethodPost, cfg.Server+"/api/tom/sync", bytes.NewReader(data))
	req.Header.Set("Authorization", "Bearer "+cfg.Token)
	req.Header.Set("Content-Type", "application/xml")
	req.Header.Set("User-Agent", "UltimoTurno-TOM/"+version)
	res, err := client.Do(req)
	if err != nil {
		logf("… Sin conexión, reintento %s en 20 segundos.", name)
		st.retryAt = time.Now().Add(20 * time.Second)
		return
	}
	defer res.Body.Close()
	var r syncReply
	json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&r)

	switch {
	case res.StatusCode == http.StatusOK && r.Skipped:
		logf("· %s: %s", name, r.Message)
		st.sentHash, st.pending = h, false
	case res.StatusCode == http.StatusOK:
		extra := ""
		if r.Created > 0 {
			extra += fmt.Sprintf(" · %d ronda(s) nueva(s)", r.Created)
		}
		if r.Updated > 0 {
			extra += fmt.Sprintf(" · %d resultado(s) actualizado(s)", r.Updated)
		}
		if r.Sent > 0 {
			extra += fmt.Sprintf(" · %d aviso(s) enviados", r.Sent)
		}
		logf("✓ %s subido → %s%s", name, r.Message, extra)
		st.sentHash, st.pending = h, false
	case res.StatusCode == http.StatusUnauthorized:
		logf("✗ %s", orDefault(r.Error, "El código del local no es válido."))
		fmt.Println("  Generá uno nuevo en el Panel → PC del local y pegalo acá.")
		cfg.Token = askToken()
		saveConfig(configPath(), *cfg)
	case res.StatusCode == http.StatusNotFound:
		logf("! %s: %s (reintento en 30 segundos)", name, orDefault(r.Error, "No encontré la fecha."))
		st.retryAt = time.Now().Add(30 * time.Second)
	case res.StatusCode >= 500:
		logf("… La web no respondió bien (%d). Reintento en 30 segundos.", res.StatusCode)
		st.retryAt = time.Now().Add(30 * time.Second)
	default:
		// Archivo de otro torneo, fecha jugada con la web, etc.: se espera a que el archivo cambie.
		logf("✗ %s: %s", name, orDefault(r.Error, res.Status))
		st.sentHash, st.pending = h, false
	}
}

// ---------- configuración ----------

type errUnauthorized struct{ msg string }

func (e errUnauthorized) Error() string { return e.msg }

func checkToken(client *http.Client, cfg config) (string, error) {
	req, _ := http.NewRequest(http.MethodGet, cfg.Server+"/api/tom/sync", nil)
	req.Header.Set("Authorization", "Bearer "+cfg.Token)
	req.Header.Set("User-Agent", "UltimoTurno-TOM/"+version)
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	var r struct {
		Label string `json:"label"`
		Error string `json:"error"`
	}
	json.NewDecoder(io.LimitReader(res.Body, 1<<16)).Decode(&r)
	switch {
	case res.StatusCode == http.StatusOK:
		return r.Label, nil
	case res.StatusCode == http.StatusUnauthorized:
		return "", errUnauthorized{orDefault(r.Error, "El código no es válido.")}
	default:
		return "", fmt.Errorf("%s", orDefault(r.Error, res.Status))
	}
}

func askToken() string {
	for {
		fmt.Println("Pegá el código del local (lo generás en el Panel → PC del local)")
		fmt.Print("y apretá Enter: ")
		s := clean(readLine())
		if strings.HasPrefix(s, "ut_") && len(s) > 20 {
			return s
		}
		fmt.Println("✗ Ese no parece un código válido (empieza con ut_). Probá de nuevo.")
		fmt.Println()
	}
}

func askFolder() string {
	def := defaultFolder()
	for {
		fmt.Println()
		fmt.Println("¿En qué carpeta guarda TOM los torneos?")
		fmt.Println("Podés arrastrar la carpeta (o un .tdf) a esta ventana, o escribir la ruta.")
		fmt.Printf("Enter para usar: %s\n> ", def)
		s := clean(readLine())
		if s == "" {
			s = def
		}
		if strings.EqualFold(filepath.Ext(s), ".tdf") {
			s = filepath.Dir(s)
		}
		if isDir(s) {
			n := len(scan(s))
			fmt.Printf("✓ Encontré %d torneo(s) en esa carpeta.\n", n)
			return s
		}
		fmt.Println("✗ No encuentro esa carpeta. Probá de nuevo.")
	}
}

func defaultFolder() string {
	home, _ := os.UserHomeDir()
	for _, c := range []string{
		filepath.Join(home, "Documents", "TOM"),
		filepath.Join(home, "Documentos", "TOM"),
		filepath.Join(home, "Documents"),
		filepath.Join(home, "Documentos"),
	} {
		if isDir(c) {
			return c
		}
	}
	return home
}

func configPath() string {
	dir, err := os.UserConfigDir()
	if err != nil {
		dir = "."
	}
	return filepath.Join(dir, "UltimoTurnoLiga", "config.json")
}

func loadConfig(p string) config {
	var c config
	if b, err := os.ReadFile(p); err == nil {
		json.Unmarshal(b, &c)
	}
	return c
}

func saveConfig(p string, c config) {
	os.MkdirAll(filepath.Dir(p), 0o700)
	b, _ := json.MarshalIndent(c, "", "  ")
	if err := os.WriteFile(p, b, 0o600); err != nil {
		fmt.Printf("(No pude guardar la configuración: %v. Te la voy a volver a pedir la próxima vez.)\n", err)
	}
}

// ---------- utilidades ----------

func readLine() string {
	s, err := in.ReadString('\n')
	if err != nil && s == "" {
		// Sin consola (por ejemplo, entrada cerrada): no hay forma de seguir.
		fmt.Println("\nNo hay dónde escribir. Cerrando.")
		os.Exit(1)
	}
	return s
}

// clean saca espacios y comillas que agregan Windows y PowerShell al arrastrar un archivo.
func clean(s string) string {
	s = strings.TrimSpace(s)
	s = strings.TrimPrefix(s, "& ")
	s = strings.Trim(s, `"'`)
	return strings.TrimSpace(s)
}

func isDir(p string) bool {
	info, err := os.Stat(p)
	return err == nil && info.IsDir()
}

func orDefault(s, d string) string {
	if s == "" {
		return d
	}
	return s
}

func logf(format string, a ...any) {
	fmt.Printf("[%s] %s\n", time.Now().Format("15:04:05"), fmt.Sprintf(format, a...))
}
