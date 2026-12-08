package tw

import (
	"ccsync_backend/models"
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

// FetchTasksFromTaskwarrior fetches tasks using the default commander.
// For testing, use FetchTasksFromTaskwarriorWithCommander.
func FetchTasksFromTaskwarrior(email, encryptionSecret, origin, UUID string) ([]models.Task, error) {
	return FetchTasksFromTaskwarriorWithCommander(context.Background(), DefaultCommander, email, encryptionSecret, origin, UUID)
}

// FetchTasksFromTaskwarriorWithCommander fetches tasks using the provided commander.
func FetchTasksFromTaskwarriorWithCommander(ctx context.Context, cmdr Commander, email, encryptionSecret, origin, UUID string) ([]models.Task, error) {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return nil, fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	return FetchTasks(ctx, cmdr, email, encryptionSecret, origin, UUID)
}
