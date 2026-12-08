package tw

import (
	"context"
	"strings"
)

type FakeCommander struct {
	Responses map[string][]byte
	Errors    map[string]error
	CallLog   [][]string
}

func (f *FakeCommander) Run(ctx context.Context, args ...string) ([]byte, error) {
	key := strings.Join(args, " ")
	f.CallLog = append(f.CallLog, args)

	if err, ok := f.Errors[key]; ok {
		return nil, err
	}
	if resp, ok := f.Responses[key]; ok {
		return resp, nil
	}
	if resp, ok := f.Responses[key+" "]; ok {
		return resp, nil
	}

	switch {
	case len(args) >= 2 && args[0] == "task" && args[1] == "config":
		return []byte{}, nil
	case len(args) >= 2 && args[0] == "task" && args[1] == "sync":
		return []byte{}, nil
	case len(args) >= 2 && args[0] == "task" && args[1] == "export":
		return []byte(`[]`), nil
	case len(args) >= 2 && args[0] == "task" && args[1] == "add":
		return []byte("Created task 1\n"), nil
	case len(args) >= 3 && args[0] == "task" && args[2] == "_ids":
		return []byte("1\n"), nil
	case len(args) >= 3 && args[0] == "task" && args[2] == "export":
		return []byte(`[{"uuid":"test-uuid","description":"test","project":"","tags":[],"status":"pending","urgency":0,"priority":"","due":"","start":"","end":"","entry":"","wait":"","modified":"","depends":[],"rtype":"","recur":"","annotations":[]}]`), nil
	default:
		return []byte{}, nil
	}
}

func NewFakeCommander() *FakeCommander {
	return &FakeCommander{
		Responses: make(map[string][]byte),
		Errors:    make(map[string]error),
	}
}

func (f *FakeCommander) WithResponse(args []string, response []byte) *FakeCommander {
	f.Responses[strings.Join(args, " ")] = response
	return f
}

func (f *FakeCommander) WithError(args []string, err error) *FakeCommander {
	f.Errors[strings.Join(args, " ")] = err
	return f
}
