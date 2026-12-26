package controllers

import (
	"sync"
	"testing"

	"github.com/gorilla/websocket"
)

func TestWebSocketClientRegistryConcurrentAccess(t *testing.T) {
	const (
		workers    = 16
		iterations = 1000
	)

	var wg sync.WaitGroup
	wg.Add(workers)
	for i := 0; i < workers; i++ {
		go func() {
			defer wg.Done()
			client := &websocket.Conn{}
			for j := 0; j < iterations; j++ {
				registerWebSocketClient(client)
				webSocketClientsSnapshot()
				unregisterWebSocketClient(client)
			}
		}()
	}
	wg.Wait()
}
