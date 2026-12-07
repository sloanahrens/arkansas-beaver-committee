package main

import (
	"context"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/pulumi/pulumi/sdk/v3/go/common/resource"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
	"gopkg.in/yaml.v3"
)

// kindConfig reads Pulumi.kind.yaml, then adds the keys a kind deploy sets.
func kindConfig(t *testing.T) map[string]string {
	t.Helper()
	data, err := os.ReadFile("Pulumi.kind.yaml")
	if err != nil {
		t.Fatalf("read Pulumi.kind.yaml: %v", err)
	}
	var f struct {
		Config map[string]string `yaml:"config"`
	}
	if err := yaml.Unmarshal(data, &f); err != nil {
		t.Fatalf("parse Pulumi.kind.yaml: %v", err)
	}
	if f.Config == nil {
		t.Fatalf("Pulumi.kind.yaml has no config")
	}
	f.Config["abc:env"], f.Config["abc:kubeContext"] = "local", "kind-gt-local"
	return f.Config
}

// TestKindConfigNamesTheSite holds Pulumi.kind.yaml to the site it deploys.
func TestKindConfigNamesTheSite(t *testing.T) {
	t.Parallel()
	cfg := kindConfig(t)
	if got := cfg["abc:app"]; got != "abc" {
		t.Errorf("Pulumi.kind.yaml's abc:app = %q, want abc", got)
	}
	if path, _, _ := strings.Cut(cfg["abc:image.app"], "@"); path != "forgejo:3000/bot-registry/arkansas-beaver-committee/app" {
		t.Errorf("Pulumi.kind.yaml's abc:image.app is %q, want the beaver site's image", cfg["abc:image.app"])
	}
}

// records is the Pulumi mock monitor: it records each resource and answers it with its inputs as state.
type records struct {
	mu     sync.Mutex
	byName map[string]pulumi.MockResourceArgs
}

func (r *records) Call(pulumi.MockCallArgs) (resource.PropertyMap, error) {
	return resource.PropertyMap{}, nil
}

func (r *records) NewResource(args pulumi.MockResourceArgs) (string, resource.PropertyMap, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.byName[args.TypeToken+"/"+args.Name] = args
	return args.Name + "-id", args.Inputs, nil
}

// TestProgramDeploysTheWebService asserts the mocked program's web image, port and path.
func TestProgramDeploysTheWebService(t *testing.T) {
	t.Parallel()
	cfg := kindConfig(t)
	rec := &records{byName: map[string]pulumi.MockResourceArgs{}}
	ctx, err := pulumi.NewContext(context.Background(), pulumi.RunInfo{
		Project: "abc", Stack: "kind", Config: cfg, Mocks: rec,
	})
	if err != nil {
		t.Fatalf("context: %v", err)
	}
	if err := pulumi.RunWithContext(ctx, program); err != nil {
		t.Fatalf("the program failed: %v", err)
	}
	rec.mu.Lock()
	dep, ok := rec.byName["kubernetes:apps/v1:Deployment/web"]
	rec.mu.Unlock()
	if !ok {
		t.Fatalf("the program created no web Deployment")
	}
	c := dep.Inputs.Mappable()["spec"].(map[string]any)["template"].(map[string]any)["spec"].(map[string]any)["containers"].([]any)[0].(map[string]any)
	if got := c["image"]; got != cfg["abc:image.app"] {
		t.Errorf("the web container's image = %v, want the pinned %q", got, cfg["abc:image.app"])
	}
	if got := c["ports"].([]any)[0].(map[string]any)["containerPort"]; got != float64(8080) {
		t.Errorf("the web container's port = %v, want 8080", got)
	}
	if got := c["readinessProbe"].(map[string]any)["httpGet"].(map[string]any)["path"]; got != "/" {
		t.Errorf("the web container's health path = %v, want /", got)
	}
}
