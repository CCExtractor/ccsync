package tw

import (
	"context"
)

func SetTaskwarriorConfig(tempDir, encryptionSecret, origin, UUID string) error {
	return SetTaskwarriorConfigWithCommander(context.Background(), DefaultCommander, tempDir, encryptionSecret, origin, UUID)
}

func SetTaskwarriorConfigWithCommander(ctx context.Context, cmdr Commander, tempDir, encryptionSecret, origin, UUID string) error {
	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.SetConfig(ctx, encryptionSecret, origin, UUID)
}
