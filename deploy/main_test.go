package main

import (
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/pulumi/pulumi/sdk/v3/go/common/resource"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

// The deployments these tests run: the site's two stacks, as
// Pulumi.<env>.yaml configures them. The Pulumi project is `abc`, the app name
// in the devops manifest manifests/abc.yaml, and the StaticSpec carries that
// same app name.
const (
	pulumiProject = "abc"
	appName       = "abc"

	// The two environments the site deploys to, one Pulumi stack each
	// (Pulumi.<env>.yaml). TestRunStatic runs both; stack is the one the
	// refusal tests configure, since one stack is enough to drive a refusal.
	staging = "staging"
	prod    = "prod"
	stack   = staging

	// hostingSiteType is the one resource a static deployment creates, as
	// Pulumi names it (the library's static policy, appdeploy/static.go).
	hostingSiteType = "gcp:firebase/hostingSite:HostingSite"

	// The library this program deploys with, and the exact version deploy/go.mod
	// pins it to. RunStatic, the static program's entry point, is in v0.1.7;
	// v0.1.6 does not carry it. An upgrade is an ordinary change request, never
	// a branch or a pseudo-version.
	devopsModule  = "gt.local/devops"
	devopsVersion = "v0.1.7"

	// maxProgramLines bounds the program's size: every app repo carries a copy
	// of it, so it stays small. The plan set fifteen lines for the library's
	// example program (devops docs/plan.md, bead B1.6); the budget here is the
	// one the app carried before it went static, and the static program fits
	// well inside it.
	maxProgramLines = 40
)

// stackSetting reads one `abc:<key>` setting out of an environment's Pulumi
// stack file: the config the program itself reads that value from, so the test
// and the deployment cannot disagree about the project or the site ID.
//
// The stack files are Pulumi's flat `config:` maps of `key: value` lines and
// this needs one key of one file, so it reads the file rather than taking on a
// YAML dependency in a module otherwise pinned to the library it deploys with.
// A read that fails, or a file that no longer declares the setting, panics:
// every test that names a resource fails with it, which is the point.
func stackSetting(env, key string) string {
	path := "Pulumi." + env + ".yaml"
	source, err := os.ReadFile(path)
	if err != nil {
		panic(fmt.Sprintf("read the stack config %s: %v", path, err))
	}

	prefix := pulumiProject + ":" + key + ":"
	for _, line := range strings.Split(string(source), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "#") {
			continue
		}
		value, found := strings.CutPrefix(line, prefix)
		if !found {
			continue
		}
		if value = strings.Trim(strings.TrimSpace(value), "\"'"); value != "" {
			return value
		}
		break
	}

	panic(fmt.Sprintf("the stack config %s declares no %s setting", path, prefix))
}

// stackConfig renders one environment's stack configuration: the values
// Pulumi.<env>.yaml holds, plus whatever the caller adds on top of them, which
// is how a test supplies a value the library must refuse. The name and the
// environment are the constants above; the project and the site ID are the
// stack file's, so a stack that moved project or site fails here rather than
// passing against a copy of the old value.
func stackConfig(env string, extra map[string]string) string {
	settings := map[string]string{
		"abc:name":    appName,
		"abc:env":     env,
		"abc:project": stackSetting(env, "project"),
		"abc:siteId":  stackSetting(env, "siteId"),
	}
	for key, value := range extra {
		settings[key] = value
	}

	rendered, err := json.Marshal(settings)
	if err != nil {
		panic(fmt.Sprintf("render the %s stack's config: %v", env, err))
	}
	return string(rendered)
}

// createdResource is one registration the mock provider saw: what was created,
// what Pulumi named it, and the inputs it was created with.
type createdResource struct {
	typeToken string
	name      string
	inputs    resource.PropertyMap
}

// deployMonitor stands in for the provider: it records every resource
// registration, so the program runs end to end without a credential or a
// network call.
//
// It does not run resource transforms, because the SDK's mock monitor
// deliberately does not (pulumi's mocks.go: "the mock monitor does not run
// transforms"), and the deploy policy is one. The policy is exercised where it
// lives, with a monitor that does run them (pkg/appdeploy's static tests).
type deployMonitor struct {
	created []createdResource
}

func (m *deployMonitor) NewResource(args pulumi.MockResourceArgs) (string, resource.PropertyMap, error) {
	m.created = append(m.created, createdResource{typeToken: args.TypeToken, name: args.Name, inputs: args.Inputs})
	return args.Name + "-id", args.Inputs, nil
}

// Call implements pulumi.MockResourceMonitor. The program invokes no provider
// functions.
func (m *deployMonitor) Call(pulumi.MockCallArgs) (resource.PropertyMap, error) {
	return resource.PropertyMap{}, nil
}

// find returns the one resource of typeToken the deployment created.
func (m *deployMonitor) find(t *testing.T, typeToken string) createdResource {
	t.Helper()
	var found []createdResource
	for _, res := range m.created {
		if res.typeToken == typeToken {
			found = append(found, res)
		}
	}
	if len(found) != 1 {
		t.Fatalf("the deployment created %d resources of type %s, want exactly 1; it created %v",
			len(found), typeToken, m.types())
	}
	return found[0]
}

// types lists the type of every registration, in creation order.
func (m *deployMonitor) types() []string {
	types := make([]string, 0, len(m.created))
	for _, res := range m.created {
		types = append(types, res.typeToken)
	}
	return types
}

// runProgram runs the program the way a release runs it -- its own body, under
// the mock provider, with env's stack config and whatever the caller adds on top
// of it -- and returns what the provider was asked to create, what the program
// exported, the URL it exported once that output resolves, and the error the
// program returned.
//
// The URL is resolved inside the program run: RunErr waits for every output
// created there, and the buffered channel then holds the value, so a caller
// reads it without a clock. A program that exports no URL leaves the channel
// empty, and the caller fails on that instead of waiting.
func runProgram(t *testing.T, env string, extra map[string]string) (*deployMonitor, map[string]pulumi.Input, <-chan string, error) {
	t.Helper()

	t.Setenv(pulumi.EnvConfig, stackConfig(env, extra))

	monitor := &deployMonitor{}
	urls := make(chan string, 1)
	var exports map[string]pulumi.Input
	err := pulumi.RunErr(func(ctx *pulumi.Context) error {
		if err := program(ctx); err != nil {
			return err
		}
		exports = ctx.GetCurrentExportMap()
		if url, ok := exports["url"].(pulumi.StringOutput); ok {
			url.ApplyT(func(url string) string { urls <- url; return url })
		}
		return nil
	}, pulumi.WithMocks(pulumiProject, env, monitor))
	return monitor, exports, urls, err
}

// deploy runs the program for env and fails the test if it fails, for the tests
// whose subject is what a working deploy produces.
func deploy(t *testing.T, env string) (*deployMonitor, map[string]pulumi.Input, <-chan string) {
	t.Helper()

	monitor, exports, urls, err := runProgram(t, env, nil)
	if err != nil {
		t.Fatalf("the program failed: %v", err)
	}
	return monitor, exports, urls
}

// TestRunStatic runs the program the way a release runs it -- its own body,
// under the mock provider -- once per environment, and asserts what a static
// deploy produces: exactly one Firebase Hosting site, for that stack's project
// and site ID, and the site URL the program exports for whoever deployed it.
func TestRunStatic(t *testing.T) {
	for _, env := range []string{staging, prod} {
		t.Run(env, func(t *testing.T) {
			monitor, exports, urls := deploy(t, env)

			// The site and nothing else: a static program creates no service,
			// no invoker binding and no other resource.
			if want := []string{hostingSiteType}; !slices.Equal(monitor.types(), want) {
				t.Errorf("the deployment created %v, want exactly %v", monitor.types(), want)
			}

			siteID := stackSetting(env, "siteId")
			site := monitor.find(t, hostingSiteType)
			if site.name != siteID {
				t.Errorf("the site resource is named %q, want %q", site.name, siteID)
			}
			if got := stringProp(t, site.inputs["project"], "the site's project"); got != stackSetting(env, "project") {
				t.Errorf("the site is in project %q, want %q", got, stackSetting(env, "project"))
			}
			if got := stringProp(t, site.inputs["siteId"], "the site's ID"); got != siteID {
				t.Errorf("the site's siteId = %q, want %q", got, siteID)
			}

			// The program exports the site's URL, which the release's verify
			// step reads back (release static publish prints it).
			exported, ok := exports["url"]
			if !ok {
				t.Fatalf("the program exported no url; it exported %d outputs", len(exports))
			}
			if _, ok := exported.(pulumi.StringOutput); !ok {
				t.Fatalf("the program exported url as %T, want the site URL", exported)
			}
			// The engine resolved the export before RunErr returned, so the
			// value is in the channel already; one that never resolves is the
			// failure.
			select {
			case got := <-urls:
				if want := "https://" + siteID + ".web.app"; got != want {
					t.Errorf("the exported url = %q, want %q", got, want)
				}
			default:
				t.Fatal("the url the program exported never resolved")
			}
		})
	}
}

// TestRunStaticRefusesAnInvalidSpec drives every refusal branch in the program:
// a stack whose config the library will not accept fails the deploy with an
// error naming the field, and creates nothing.
func TestRunStaticRefusesAnInvalidSpec(t *testing.T) {
	values := []struct{ name, key, value, want string }{
		{"a site ID too short", "siteId", "abc", "SiteID"},
		{"an environment the library does not deploy", "env", "dev", "Env"},
	}
	for _, bad := range values {
		t.Run(bad.name, func(t *testing.T) {
			monitor, _, _, err := runProgram(t, stack, map[string]string{pulumiProject + ":" + bad.key: bad.value})
			if err == nil {
				t.Fatalf("the program accepted %s %q, want a refusal", bad.key, bad.value)
			}
			if got := err.Error(); !strings.Contains(got, bad.want) {
				t.Errorf("the program failed with %q, want a message naming %q", got, bad.want)
			}
			if created := monitor.types(); len(created) != 0 {
				t.Errorf("the refused deploy created %v, want the refusal before anything is created", created)
			}
		})
	}
}

// TestConfigPinsTheDevopsVersion holds deploy/go.mod to the one library version
// the static program is written against: an exact release that carries
// RunStatic. A branch, a pseudo-version, an older release or no requirement at
// all fails here.
func TestConfigPinsTheDevopsVersion(t *testing.T) {
	version, found := goModRequirement(t, devopsModule)
	if !found {
		t.Fatalf("deploy/go.mod requires no %s; the program calls appdeploy.RunStatic, which only the pinned library provides", devopsModule)
	}
	if version != devopsVersion {
		t.Errorf("deploy/go.mod requires %s %s, want exactly %s", devopsModule, version, devopsVersion)
	}
}

// TestConfigHasNoReplaceDirective holds deploy/go.mod to the published library:
// a replace line would compile the program against a local or forked copy
// nobody published, which is not what a release runs.
func TestConfigHasNoReplaceDirective(t *testing.T) {
	for i, line := range strings.Split(readGoMod(t), "\n") {
		text := strings.TrimSpace(line)
		if text == "" || strings.HasPrefix(text, "//") {
			continue
		}
		if fields := strings.Fields(text); len(fields) > 0 && fields[0] == "replace" {
			t.Errorf("deploy/go.mod:%d has a replace directive (%q); the program builds against the published library", i+1, text)
		}
	}
}

// TestProgramIsSmallEnough holds the program to the size an app's program is
// allowed: main.go is maxProgramLines code lines or fewer, excluding imports.
// Comments and blank lines are not code an app author writes, so they do not
// count; the package clause and every code line do.
func TestProgramIsSmallEnough(t *testing.T) {
	source, err := os.ReadFile("main.go")
	if err != nil {
		t.Fatalf("read the program: %v", err)
	}

	lines := 0
	importing := false
	for _, line := range strings.Split(string(source), "\n") {
		text := strings.TrimSpace(line)
		if text == "import (" {
			importing = true
			continue
		}
		if importing {
			importing = text != ")"
			continue
		}
		if text == "" || strings.HasPrefix(text, "//") {
			continue
		}
		lines++
	}

	if lines > maxProgramLines {
		t.Errorf("main.go has %d code lines, want at most %d: an app's program stays small because every app repo carries a copy of it",
			lines, maxProgramLines)
	}
}

// readGoMod returns deploy/go.mod's text.
func readGoMod(t *testing.T) string {
	t.Helper()
	source, err := os.ReadFile("go.mod")
	if err != nil {
		t.Fatalf("read deploy/go.mod: %v", err)
	}
	return string(source)
}

// goModRequirement reports the version deploy/go.mod requires modulePath at, in
// a require block or a one-line require, and whether it requires it at all.
func goModRequirement(t *testing.T, modulePath string) (string, bool) {
	t.Helper()
	for _, line := range strings.Split(readGoMod(t), "\n") {
		text := strings.TrimSpace(line)
		if text == "" || strings.HasPrefix(text, "//") {
			continue
		}
		fields := strings.Fields(text)
		if len(fields) >= 2 && fields[0] == modulePath {
			return strings.Trim(fields[1], "\""), true
		}
	}
	return "", false
}

// stringProp reads one string property out of a registration, failing the test
// with the property's name rather than panicking on a shape the SDK changed.
func stringProp(t *testing.T, value resource.PropertyValue, what string) string {
	t.Helper()
	if !value.IsString() {
		t.Fatalf("%s is not a string: %#v", what, value)
	}
	return value.StringValue()
}
