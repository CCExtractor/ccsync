package tw

import (
	"context"
	"os/exec"
)

type Commander interface {
	Run(ctx context.Context, args ...string) ([]byte, error)
}

type RealCommander struct{}

func (RealCommander) Run(ctx context.Context, args ...string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, "task", args...)
	return cmd.CombinedOutput()
}

var DefaultCommander Commander = RealCommander{}
