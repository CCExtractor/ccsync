package tw

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"ccsync_backend/models"
	"ccsync_backend/utils"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func configCalls(secret, origin, uuid string) [][]string {
	return [][]string{
		{"config", "sync.encryption_secret", secret, "rc.confirmation=off"},
		{"config", "sync.server.origin", origin, "rc.confirmation=off"},
		{"config", "sync.server.client_id", uuid, "rc.confirmation=off"},
	}
}

func expectedCalls(secret, origin, uuid string, rest ...[]string) [][]string {
	calls := configCalls(secret, origin, uuid)
	return append(calls, rest...)
}

func assertTaskCalls(t *testing.T, calls []recordedTaskCall, want [][]string) {
	t.Helper()
	got := make([][]string, len(calls))
	for i, call := range calls {
		got[i] = call.Args
	}
	assert.Equal(t, want, got)
}

func assertIsolatedCalls(t *testing.T, calls []recordedTaskCall, wantDir string) {
	t.Helper()
	require.NotEmpty(t, calls)
	for i, call := range calls {
		assert.Equal(t, wantDir, call.Dir, "call %d working directory", i)
		assert.Equal(t, wantDir, call.TaskData, "call %d TASKDATA", i)
		assert.Equal(t, filepath.Join(wantDir, "taskrc"), call.TaskRC, "call %d TASKRC", i)
	}
}

func TestSetTaskwarriorConfig(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})
	tempDir := t.TempDir()

	err := SetTaskwarriorConfig(tempDir, "secret", "https://sync.example", "client-uuid")
	require.NoError(t, err)

	calls := fake.calls(t)
	assertTaskCalls(t, calls, configCalls("secret", "https://sync.example", "client-uuid"))
	assertIsolatedCalls(t, calls, tempDir)
}

func TestSetTaskwarriorConfig_ErrorPropagates(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{failContains: "sync.server.origin"})

	err := SetTaskwarriorConfig(t.TempDir(), "secret", "https://sync.example", "client-uuid")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "error setting Taskwarrior config")
	assert.Len(t, fake.calls(t), 2)
}

func TestSyncTaskwarrior(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})
	tempDir := t.TempDir()

	err := SyncTaskwarrior(tempDir)
	require.NoError(t, err)

	calls := fake.calls(t)
	assertTaskCalls(t, calls, [][]string{{"sync"}})
	assertIsolatedCalls(t, calls, tempDir)
}

func TestSyncTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failExact: "sync"})

	err := SyncTaskwarrior(t.TempDir())
	require.Error(t, err)
	assert.Contains(t, err.Error(), "error syncing Taskwarrior")
}

func TestExportTasks(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{
		exportOutput: `[{"uuid":"task-1","description":"Write tests","status":"pending"}]`,
	})
	tempDir := t.TempDir()

	tasks, err := ExportTasks(tempDir)
	require.NoError(t, err)
	require.Len(t, tasks, 1)
	assert.Equal(t, "task-1", tasks[0].UUID)
	assert.Equal(t, "Write tests", tasks[0].Description)

	calls := fake.calls(t)
	assertTaskCalls(t, calls, [][]string{{"export"}})
	assertIsolatedCalls(t, calls, tempDir)
}

func TestExportTasks_InvalidJSON(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{exportOutput: "not-json"})

	_, err := ExportTasks(t.TempDir())
	require.Error(t, err)
	assert.Contains(t, err.Error(), "error parsing tasks")
}

func TestExportTasks_CommandError(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failExact: "export"})

	_, err := ExportTasks(t.TempDir())
	require.Error(t, err)
	assert.Contains(t, err.Error(), "error executing Taskwarrior export")
}

func TestAddTaskToTaskwarrior_ArgumentsAndFlow(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{latestIDs: "42\n"})
	req := models.AddTaskRequestBody{
		Email:            "user@example.com",
		EncryptionSecret: "secret",
		UUID:             "client-uuid",
		Description:      "Ship release",
		Project:          "ccsync",
		Priority:         "H",
		Start:            "2025-03-01",
		EntryDate:        "2025-03-02",
		WaitDate:         "2025-03-03",
		End:              "2025-03-05",
		Recur:            "daily",
		Tags:             []string{"work", "high priority", ""},
		Annotations:      []models.Annotation{{Description: "first note"}, {Description: ""}, {Description: "second note"}},
		Depends:          []string{"dep-a", "dep-b"},
	}

	err := AddTaskToTaskwarrior(req, "2025-03-04T10:30:00")
	require.NoError(t, err)

	calls := fake.calls(t)
	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{
			"add", "Ship release", "project:ccsync", "priority:H", "due:2025-03-04T10:30:00",
			"start:2025-03-01", "depends:dep-a,dep-b", "entry:2025-03-02", "wait:2025-03-03",
			"recur:daily", "+work", "+high_priority",
		},
		[]string{"+LATEST", "_ids"},
		[]string{"rc.confirmation=off", "42", "done", "end:2025-03-05"},
		[]string{"rc.confirmation=off", "42", "annotate", "first note"},
		[]string{"rc.confirmation=off", "42", "annotate", "second note"},
		[]string{"sync"},
	)
	assertTaskCalls(t, calls, want)

	tempDir := calls[0].Dir
	assertIsolatedCalls(t, calls, tempDir)
	_, err = os.Stat(tempDir)
	assert.True(t, os.IsNotExist(err), "temp dir %q should be removed after call", tempDir)
}

func TestAddTaskToTaskwarrior_Minimal(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})

	err := AddTaskToTaskwarrior(models.AddTaskRequestBody{
		Email:            "user@example.com",
		EncryptionSecret: "secret",
		UUID:             "client-uuid",
		Description:      "Minimal task",
	}, "")
	require.NoError(t, err)

	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{"add", "Minimal task"},
		[]string{"sync"},
	)
	assertTaskCalls(t, fake.calls(t), want)
}

func TestAddTaskToTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failContains: "add Ship release"})

	err := AddTaskToTaskwarrior(models.AddTaskRequestBody{
		Email:            "user@example.com",
		EncryptionSecret: "secret",
		UUID:             "client-uuid",
		Description:      "Ship release",
	}, "")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "failed to add task")
}

func TestEditTaskInTaskwarrior_ModifyArguments(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})

	err := EditTaskInTaskwarrior(
		"client-uuid", "task-uuid", "user@example.com", "secret",
		"Updated task", "Project",
		"2025-12-27T14:30:00", "2025-12-30T00:00:00", "2025-12-29",
		"2025-12-31", "2025-12-28", "weekly",
		[]string{"+urgent", "-old", "new-tag"},
		[]string{"dep-1", "dep-2"},
		nil,
	)
	require.NoError(t, err)

	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{
			"task-uuid", "modify", "Updated task", "project:Project",
			"wait:2025-12-29T00:00:00", "start:2025-12-27T14:30:00",
			"entry:2025-12-30T00:00:00", "end:2025-12-31",
			"depends:dep-1,dep-2", "due:2025-12-28T00:00:00", "recur:weekly",
			"+urgent", "-old", "+new-tag",
		},
		[]string{"sync"},
	)
	assertTaskCalls(t, fake.calls(t), want)
}

func TestEditTaskInTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failContains: "modify Updated task"})

	err := EditTaskInTaskwarrior(
		"client-uuid", "task-uuid", "user@example.com", "secret",
		"Updated task", "", "", "", "", "", "", "",
		nil, nil, nil,
	)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "failed to edit task")
}

func TestModifyTaskInTaskwarrior_ArgumentsAndFlow(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})

	err := ModifyTaskInTaskwarrior(
		"client-uuid", `Say "hi"`, "Project", "H", "completed", "2025-03-03",
		"user@example.com", "secret", "task-uuid",
		[]string{"+urgent", "-work", "normal"},
		[]string{"dep-1", "dep-2"},
	)
	require.NoError(t, err)

	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{"task-uuid", "modify", `description:"Say \"hi\""`},
		[]string{"task-uuid", "modify", "project:Project"},
		[]string{"task-uuid", "modify", "priority:H"},
		[]string{"task-uuid", "modify", "due:2025-03-03"},
		[]string{"task-uuid", "modify", "depends:"},
		[]string{"task-uuid", "modify", "depends:dep-1,dep-2"},
		[]string{"task-uuid", "done", "rc.confirmation=off"},
		[]string{"task-uuid", "modify", "+urgent"},
		[]string{"task-uuid", "modify", "-work"},
		[]string{"task-uuid", "modify", "+normal"},
		[]string{"sync"},
	)
	assertTaskCalls(t, fake.calls(t), want)
}

func TestModifyTaskInTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failContains: "task-uuid modify project:Project"})

	err := ModifyTaskInTaskwarrior(
		"client-uuid", "description", "Project", "H", "pending", "2025-03-03",
		"user@example.com", "secret", "task-uuid", nil, nil,
	)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "failed to edit task project")
}

func TestCompleteTaskInTaskwarrior(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})

	err := CompleteTaskInTaskwarrior("user@example.com", "secret", "client-uuid", "task-uuid")
	require.NoError(t, err)

	calls := fake.calls(t)
	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{"task-uuid", "done", "rc.confirmation=off"},
		[]string{"sync"},
	)
	assertTaskCalls(t, calls, want)
	assertIsolatedCalls(t, calls, calls[0].Dir)
}

func TestCompleteTaskInTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failContains: "task-uuid done"})

	err := CompleteTaskInTaskwarrior("user@example.com", "secret", "client-uuid", "task-uuid")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "failed to mark task as done")
}

func TestDeleteTaskInTaskwarrior(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{})

	err := DeleteTaskInTaskwarrior("user@example.com", "secret", "client-uuid", "task-uuid")
	require.NoError(t, err)

	calls := fake.calls(t)
	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{"task-uuid", "delete", "rc.confirmation=off"},
		[]string{"sync"},
	)
	assertTaskCalls(t, calls, want)
	assertIsolatedCalls(t, calls, calls[0].Dir)
}

func TestDeleteTaskInTaskwarrior_ErrorPropagates(t *testing.T) {
	installFakeTask(t, fakeTaskOptions{failContains: "task-uuid delete"})

	err := DeleteTaskInTaskwarrior("user@example.com", "secret", "client-uuid", "task-uuid")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "failed to mark task as deleted")
}

func TestBulkTaskOperations(t *testing.T) {
	operations := []struct {
		name    string
		command string
		run     func([]string) (map[string]string, error)
	}{
		{
			name:    "complete",
			command: "done",
			run: func(ids []string) (map[string]string, error) {
				return CompleteTasksInTaskwarrior("user@example.com", "secret", "client-uuid", ids)
			},
		},
		{
			name:    "delete",
			command: "delete",
			run: func(ids []string) (map[string]string, error) {
				return DeleteTasksInTaskwarrior("user@example.com", "secret", "client-uuid", ids)
			},
		},
	}

	for _, op := range operations {
		op := op

		t.Run(op.name+"/success", func(t *testing.T) {
			fake := installFakeTask(t, fakeTaskOptions{})

			failed, err := op.run([]string{"task-1", "task-2"})
			require.NoError(t, err)
			assert.Empty(t, failed)

			calls := fake.calls(t)
			want := expectedCalls("secret", testContainerOrigin, "client-uuid",
				[]string{"sync"},
				[]string{"task-1", op.command, "rc.confirmation=off"},
				[]string{"task-2", op.command, "rc.confirmation=off"},
				[]string{"sync"},
			)
			assertTaskCalls(t, calls, want)
			assertIsolatedCalls(t, calls, calls[0].Dir)
		})

		t.Run(op.name+"/partialFailure", func(t *testing.T) {
			fake := installFakeTask(t, fakeTaskOptions{
				failExact: "task-1 " + op.command + " rc.confirmation=off",
			})

			failed, err := op.run([]string{"task-1", "task-2"})
			require.NoError(t, err)
			require.Len(t, failed, 1)
			assert.Contains(t, failed, "task-1")
			assert.NotContains(t, failed, "task-2")
			assert.NotEmpty(t, failed["task-1"])

			calls := fake.calls(t)
			want := expectedCalls("secret", testContainerOrigin, "client-uuid",
				[]string{"sync"},
				[]string{"task-1", op.command, "rc.confirmation=off"},
				[]string{"task-2", op.command, "rc.confirmation=off"},
				[]string{"sync"},
			)
			assertTaskCalls(t, calls, want)
		})
	}
}

func TestFetchTasksFromTaskwarrior(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{
		exportOutput: `[{"uuid":"task-1","description":"Fetched task","status":"pending","project":"ccsync","tags":["work"]}]`,
	})

	tasks, err := FetchTasksFromTaskwarrior("user@example.com", "secret", testContainerOrigin, "client-uuid")
	require.NoError(t, err)
	require.Len(t, tasks, 1)
	assert.Equal(t, "task-1", tasks[0].UUID)
	assert.Equal(t, "Fetched task", tasks[0].Description)
	assert.Equal(t, []string{"work"}, tasks[0].Tags)

	calls := fake.calls(t)
	want := expectedCalls("secret", testContainerOrigin, "client-uuid",
		[]string{"sync"},
		[]string{"export"},
	)
	assertTaskCalls(t, calls, want)
	assertIsolatedCalls(t, calls, calls[0].Dir)
}

func TestFetchTasksFromTaskwarrior_SyncErrorPropagates(t *testing.T) {
	fake := installFakeTask(t, fakeTaskOptions{failExact: "sync"})

	tasks, err := FetchTasksFromTaskwarrior("user@example.com", "secret", testContainerOrigin, "client-uuid")
	require.Error(t, err)
	assert.Nil(t, tasks)
	assert.Contains(t, err.Error(), "error syncing Taskwarrior")

	want := configCalls("secret", testContainerOrigin, "client-uuid")
	want = append(want, []string{"sync"})
	assertTaskCalls(t, fake.calls(t), want)
}

// TestExportTasks_RealTaskwarrior runs only when the real binary is installed.
// Other operations normally require a configured Taskserver because they call
// `task sync`; export is exercised here with real Taskwarrior output.
func TestExportTasks_RealTaskwarrior(t *testing.T) {
	if _, err := exec.LookPath("task"); err != nil {
		t.Skip("taskwarrior binary is not installed")
	}

	tempDir := t.TempDir()
	require.NoError(t, SetTaskwarriorConfig(tempDir, "secret", testContainerOrigin, "client-uuid"))
	require.NoError(t, utils.ExecTaskInDir(tempDir, "add", "Real Taskwarrior task"))

	tasks, err := ExportTasks(tempDir)
	require.NoError(t, err)
	require.Len(t, tasks, 1)
	assert.Equal(t, "Real Taskwarrior task", tasks[0].Description)
}
