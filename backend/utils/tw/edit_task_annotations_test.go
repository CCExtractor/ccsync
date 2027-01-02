package tw

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"ccsync_backend/models"
)

// installFakeTask puts a fake `task` executable first on PATH. It logs every
// invocation's arguments to a file and, for `export`, prints a task that
// already has one annotation. It returns the path of the log file.
func installFakeTask(t *testing.T) string {
	t.Helper()
	binDir := t.TempDir()
	logFile := filepath.Join(t.TempDir(), "task-calls.log")

	script := `#!/bin/sh
echo "$*" >> "$FAKE_TASK_LOG"
for arg in "$@"; do
	if [ "$arg" = "export" ]; then
		echo '[{"uuid":"task-uuid","description":"x","annotations":[{"entry":"20260101T000000Z","description":"old note"}]}]'
	fi
done
exit 0
`
	if err := os.WriteFile(filepath.Join(binDir, "task"), []byte(script), 0o755); err != nil {
		t.Fatalf("writing fake task: %v", err)
	}
	t.Setenv("PATH", binDir+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("FAKE_TASK_LOG", logFile)
	return logFile
}

func TestEditTaskAnnotations(t *testing.T) {
	for _, tc := range []struct{ name, body, want string }{
		{"omitted", `{}`, ""},
		{"null", `{"annotations":null}`, ""},
		{"clear", `{"annotations":[]}`, "task-uuid denotate old note"},
		{"replace", `{"annotations":[{"description":"new note"}]}`, "task-uuid denotate old note\ntask-uuid annotate new note"},
		{"unchanged", `{"annotations":[{"description":"old note"}]}`, ""},
		{"add", `{"annotations":[{"description":"old note"},{"description":"new note"}]}`, "task-uuid annotate new note"},
		{"duplicate", `{"annotations":[{"description":"old note"},{"description":"old note"}]}`, "task-uuid annotate old note"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			logFile := installFakeTask(t)
			var req models.EditTaskRequestBody
			if err := json.Unmarshal([]byte(tc.body), &req); err != nil {
				t.Fatal(err)
			}
			err := EditTaskInTaskwarrior("client-uuid", "task-uuid", "user@example.com", "secret",
				"x", "", "", "", "", "", "", "", nil, nil, req.Annotations)
			if err != nil {
				t.Fatal(err)
			}
			data, err := os.ReadFile(logFile)
			if err != nil {
				t.Fatal(err)
			}
			var calls []string
			for _, call := range strings.Split(string(data), "\n") {
				if strings.Contains(call, " denotate ") || strings.Contains(call, " annotate ") {
					calls = append(calls, call)
				}
			}
			if got := strings.Join(calls, "\n"); got != tc.want {
				t.Errorf("annotation commands = %q, want %q", got, tc.want)
			}
		})
	}
}
