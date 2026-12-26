package tw

import (
	"bufio"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const testContainerOrigin = "https://sync.example"

type fakeTaskOptions struct {
	exportOutput string
	latestIDs    string
	failContains string
	failExact    string
}

type recordedTaskCall struct {
	Dir      string
	TaskData string
	TaskRC   string
	Args     []string
}

type fakeTask struct {
	logPath string
}

// installFakeTask puts a fake `task` executable on PATH. It records each call's
// working directory, TASKDATA/TASKRC environment, and arguments, and can emit
// canned export/ID output or force a matching command to fail.
func installFakeTask(t *testing.T, opts fakeTaskOptions) *fakeTask {
	t.Helper()

	if opts.exportOutput == "" {
		opts.exportOutput = "[]"
	}
	if opts.latestIDs == "" {
		opts.latestIDs = "1"
	}

	binDir := t.TempDir()
	logPath := filepath.Join(t.TempDir(), "task-calls.log")
	script := `#!/bin/sh
log="$FAKE_TASK_LOG"
{
	printf 'CALL\n'
	printf 'DIR=%s\n' "$(pwd)"
	printf 'TASKDATA=%s\n' "${TASKDATA-}"
	printf 'TASKRC=%s\n' "${TASKRC-}"
	for arg in "$@"; do
		printf 'ARG=%s\n' "$arg"
	done
} >> "$log"

if [ -n "${FAKE_TASK_FAIL_EXACT-}" ] && [ "$*" = "$FAKE_TASK_FAIL_EXACT" ]; then
	echo "simulated task failure: $*" >&2
	exit 1
fi

if [ -n "${FAKE_TASK_FAIL_CONTAINS-}" ]; then
	case "$*" in
		*"$FAKE_TASK_FAIL_CONTAINS"*)
			echo "simulated task failure: $*" >&2
			exit 1
			;;
	esac
fi

for arg in "$@"; do
	if [ "$arg" = "export" ]; then
		printf '%s' "${FAKE_TASK_EXPORT-}"
		break
	fi
done

if [ "$1" = "+LATEST" ] && [ "$2" = "_ids" ]; then
	printf '%s' "${FAKE_TASK_IDS-}"
fi
exit 0
`
	if err := os.WriteFile(filepath.Join(binDir, "task"), []byte(script), 0o755); err != nil {
		t.Fatalf("writing fake task: %v", err)
	}

	t.Setenv("PATH", binDir)
	t.Setenv("FAKE_TASK_LOG", logPath)
	t.Setenv("FAKE_TASK_EXPORT", opts.exportOutput)
	t.Setenv("FAKE_TASK_IDS", opts.latestIDs)
	t.Setenv("FAKE_TASK_FAIL_CONTAINS", opts.failContains)
	t.Setenv("FAKE_TASK_FAIL_EXACT", opts.failExact)
	t.Setenv("CONTAINER_ORIGIN", testContainerOrigin)
	t.Setenv("TASKDATA", "/host/should-not-be-used/.task")
	t.Setenv("TASKRC", "/host/should-not-be-used/.taskrc")

	return &fakeTask{logPath: logPath}
}

func (f *fakeTask) calls(t *testing.T) []recordedTaskCall {
	t.Helper()

	data, err := os.ReadFile(f.logPath)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		t.Fatalf("reading fake task log: %v", err)
	}

	var calls []recordedTaskCall
	scanner := bufio.NewScanner(strings.NewReader(string(data)))
	for scanner.Scan() {
		line := scanner.Text()
		switch {
		case line == "CALL":
			calls = append(calls, recordedTaskCall{})
		case strings.HasPrefix(line, "DIR="):
			calls[len(calls)-1].Dir = strings.TrimPrefix(line, "DIR=")
		case strings.HasPrefix(line, "TASKDATA="):
			calls[len(calls)-1].TaskData = strings.TrimPrefix(line, "TASKDATA=")
		case strings.HasPrefix(line, "TASKRC="):
			calls[len(calls)-1].TaskRC = strings.TrimPrefix(line, "TASKRC=")
		case strings.HasPrefix(line, "ARG="):
			calls[len(calls)-1].Args = append(calls[len(calls)-1].Args, strings.TrimPrefix(line, "ARG="))
		}
	}
	if err := scanner.Err(); err != nil {
		t.Fatalf("scanning fake task log: %v", err)
	}
	return calls
}
