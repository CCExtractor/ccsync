package tw

import (
	"context"
)

func SyncTaskwarrior(tempDir string) error {
	return SyncTaskwarriorWithCommander(context.Background(), DefaultCommander, tempDir)
}

func SyncTaskwarriorWithCommander(ctx context.Context, cmdr Commander, tempDir string) error {
	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.Sync(ctx)
}
