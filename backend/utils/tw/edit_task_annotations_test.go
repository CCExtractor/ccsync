package tw

import (
	"encoding/json"
	"strings"
	"testing"

	"ccsync_backend/models"
)

func TestEditTaskAnnotations(t *testing.T) {
	for _, tc := range []struct{ name, body, want string }{
		{"omitted", `{}`, ""},
		{"null", `{"annotations":null}`, ""},
		{"clear", `{"annotations":[]}`, "task-uuid denotate old note"},
		{"replace", `{"annotations":[{"description":"new note"}]}`, "task-uuid denotate old note\ntask-uuid annotate new note"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			fake := installFakeTask(t, fakeTaskOptions{
				exportOutput: `[{"uuid":"task-uuid","description":"x","annotations":[{"entry":"20260101T000000Z","description":"old note"}]}]`,
			})
			var req models.EditTaskRequestBody
			if err := json.Unmarshal([]byte(tc.body), &req); err != nil {
				t.Fatal(err)
			}
			err := EditTaskInTaskwarrior("client-uuid", "task-uuid", "user@example.com", "secret",
				"x", "", "", "", "", "", "", "", nil, nil, req.Annotations)
			if err != nil {
				t.Fatal(err)
			}
			var calls []string
			for _, call := range fake.calls(t) {
				if len(call.Args) >= 2 && (call.Args[1] == "denotate" || call.Args[1] == "annotate") {
					calls = append(calls, strings.Join(call.Args, " "))
				}
			}
			if got := strings.Join(calls, "\n"); got != tc.want {
				t.Errorf("annotation commands = %q, want %q", got, tc.want)
			}
		})
	}
}
