//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

// setupConsole pone la consola en UTF-8 (para tildes y ñ) y le da título a la ventana.
func setupConsole() {
	k := syscall.NewLazyDLL("kernel32.dll")
	k.NewProc("SetConsoleOutputCP").Call(65001)
	k.NewProc("SetConsoleCP").Call(65001)
	if t, err := syscall.UTF16PtrFromString("Último Turno – TOM"); err == nil {
		k.NewProc("SetConsoleTitleW").Call(uintptr(unsafe.Pointer(t)))
	}
}
