package utils

import (
	"errors"
	"fmt"

	"github.com/google/uuid"
)

// ValidateTaskUUIDs checks that every ID is a UUID in its standard 36-character form.
// Task IDs are passed to the task command, which expects a UUID there.
func ValidateTaskUUIDs(taskUUIDs ...string) error {
	for _, taskUUID := range taskUUIDs {
		// uuid.Parse alone also accepts braces, a urn prefix and no dashes.
		if _, err := uuid.Parse(taskUUID); err != nil || len(taskUUID) != 36 {
			return errors.New("task UUID is not valid")
		}
	}
	return nil
}

// ValidateDependencies validates dependencies
func ValidateDependencies(depends []string, currentTaskUUID string) error {
	if len(depends) == 0 {
		return nil
	}

	// check for self-dependency
	for _, dep := range depends {
		if dep == currentTaskUUID {
			return fmt.Errorf("task cannot depend on itself: %s", dep)
		}
	}

	return nil
}

type TaskDependency struct {
	UUID    string   `json:"uuid"`
	Depends []string `json:"depends"`
	Status  string   `json:"status"`
}

func ValidateCircularDependencies(depends []string, currentTaskUUID string, existingTasks []TaskDependency) error {
	if len(depends) == 0 {
		return nil
	}

	dependencyGraph := make(map[string][]string)
	for _, task := range existingTasks {
		if task.Status == "pending" {
			dependencyGraph[task.UUID] = task.Depends
		}
	}

	dependencyGraph[currentTaskUUID] = depends

	if hasCycle := detectCycle(dependencyGraph, currentTaskUUID); hasCycle {
		return fmt.Errorf("circular dependency detected: adding these dependencies would create a cycle")
	}

	return nil
}

// (0): unvisited,  (1): visiting,(2): visited
func detectCycle(graph map[string][]string, startNode string) bool {
	color := make(map[string]int)
	return dfsHasCycle(graph, startNode, color)
}

func dfsHasCycle(graph map[string][]string, node string, color map[string]int) bool {
	if color[node] == 1 {
		return true
	}
	if color[node] == 2 {
		return false
	}

	color[node] = 1
	for _, dep := range graph[node] {
		if dfsHasCycle(graph, dep, color) {
			return true
		}
	}
	color[node] = 2
	return false
}
