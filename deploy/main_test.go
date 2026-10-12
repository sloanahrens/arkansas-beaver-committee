package main

import (
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/pulumi/pulumi/sdk/v3/go/common/resource"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

// The deployment these tests run: the site's staging stack, as
// Pulumi.staging.yaml configures it. The Pulumi project is `abc`, the app name
// in the devops manifest manifests/abc.yaml, and the Spec carries that same
// app name, so the Cloud Run service is abc-staging — the `<name>-<env>`
// internal/gcp.ServiceName builds, and the name the patrol traces a service
// back to its app by.
const (
	pulumiProject = "abc"
	appName       = "abc"

	// The two environments the site deploys to, one Pulumi stack each
	// (Pulumi.<env>.yaml), and the one these tests run: staging, as
	// Pulumi.staging.yaml configures it. Prod appears where the library treats
	// the two differently -- the instance cap (TestProdKeepsTheDefaultInstanceCap).
	staging = "staging"
	prod    = "prod"
	stack   = staging

	serviceName = appName + "-" + stack

	// The two resource types a deployment may create, as Pulumi names them.
	serviceType   = "gcp:cloudrunv2/service:Service"
	iamMemberType = "gcp:cloudrunv2/serviceIamMember:ServiceIamMember"

	// The container contract the deploy system depends on: the server listens
	// on 8080, it answers on /api/health, and a release health-checks that path
	// after it deploys.
	healthPath = "/api/health"
	port       = 8080

	memory = "512Mi"

	// The instance ceiling each environment is deployed with, and the two
	// halves of the cost posture v0.1.2 fixes. Staging is capped at one
	// instance: it redeploys on every landing, so a higher cap multiplies the
	// cost of every one while it runs nothing. Prod keeps the default, because
	// it takes one release at a time and its traffic is real.
	stagingMaxScale = 1
	prodMaxScale    = 3

	// The labels every resource the library creates carries (appdeploy.Labels),
	// two of them fixed and two from the Spec.
	managedByLabel = "pulumi"
	ownerLabel     = "gastown"

	// deployedAtKey is the stack config key the release flow records the time it
	// applied an image under, and testDeployedAt is the value an apply of this
	// stack would leave there: the UTC RFC 3339 timestamp set_deployed_at_config
	// writes (the devops repository's scripts/release/lib.sh; this repository's
	// copy is re-pinned to carry it). A release writes it, so no stack file here
	// declares it -- Pulumi.staging.yaml is the repository's half of the config.
	deployedAtKey  = "deployedAt"
	testDeployedAt = "2026-10-09T00:14:07Z"

	// maxProgramLines bounds the program's size: every app repo carries a copy
	// of it, so it stays small. The plan set fifteen lines for the library's
	// example program (devops docs/plan.md, bead B1.6), the size this program
	// first had; reading the release's deployedAt is part of what an app's
	// program does and is most of the difference, so the budget moved with it.
	maxProgramLines = 40
)

// The deployment's GCP project id, and the two identities that hang off it.
//
// gcpProject is read out of the stack file the program itself reads `project`
// from (mustStackProject), not written here: Pulumi.staging.yaml and
// Pulumi.prod.yaml are the one place the id is written, so renaming the project
// is an edit to those two files and to nothing in this test.
var (
	gcpProject = mustStackProject("Pulumi." + stack + ".yaml")

	// imageDigest is the value a release pins in the staging stack.
	imageDigest = imageDigestIn(gcpProject)

	// runtimeAccount is the runtime service account bootstrap creates for this
	// app from its manifest. appdeploy.Run requires the service to run as
	// exactly this account, which is why the Spec's Name has to be the
	// manifest's app name and not anything else.
	runtimeAccount = "runtime-" + appName + "@" + gcpProject + ".iam.gserviceaccount.com"
)

// mustStackProject reads the `abc:project` setting out of a Pulumi stack file:
// the config the program itself reads `project` from, so the test and the
// deployment cannot disagree about which project the site lives in.
//
// The stack files are Pulumi's flat `config:` maps of `key: value` lines and
// this needs one key of one file, so it reads the file rather than taking on a
// YAML dependency in a module otherwise pinned to the library it deploys with.
// A read that fails, or a file that no longer declares the setting, panics:
// every test that names a resource fails with it, which is the point.
func mustStackProject(path string) string {
	source, err := os.ReadFile(path)
	if err != nil {
		panic(fmt.Sprintf("read the stack config %s: %v", path, err))
	}

	key := pulumiProject + ":project:"
	for _, line := range strings.Split(string(source), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "#") {
			continue
		}
		value, found := strings.CutPrefix(line, key)
		if !found {
			continue
		}
		if value = strings.Trim(strings.TrimSpace(value), "\"'"); value != "" {
			return value
		}
		break
	}

	panic(fmt.Sprintf("the stack config %s declares no %s setting", path, key))
}

// imageDigestIn is the value a release pins in the stack before the preview
// (scripts/release/lib.sh, set_digest_config). The registry path is the one
// build_push.sh derives for this app in project; the digest itself is a
// placeholder, because the real one does not exist until a release builds a tag.
// What is asserted is that the pinned value reaches the container.
func imageDigestIn(project string) string {
	return "us-central1-docker.pkg.dev/" + project + "/apps/" + appName +
		"@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
}

// serviceNameIn is the Cloud Run service name in env: the `<name>-<env>`
// internal/gcp.ServiceName builds, and the name the patrol traces a service back
// to its app by.
func serviceNameIn(env string) string {
	return appName + "-" + env
}

// serviceURIIn is the address the mock provider reports for a created service in
// env. The .invalid domain is reserved for exactly this (RFC 2606), so nothing
// here can be mistaken for a deployed site.
func serviceURIIn(env string) string {
	return "https://" + serviceNameIn(env) + ".invalid/"
}

// stackConfig renders one environment's stack configuration: the values
// Pulumi.<env>.yaml holds, plus the digest a release pins, plus whatever the
// caller adds on top of them -- the deployedAt a release records, which the
// repository's own stack files deliberately do not carry. The project is that
// file's (mustStackProject); building the rest from the constants above keeps
// the test from drifting from what the stack files declare, which is the same
// deployment in both environments (Pulumi.prod.yaml).
func stackConfig(env string, extra map[string]string) string {
	project := mustStackProject("Pulumi." + env + ".yaml")
	settings := map[string]string{
		"abc:name":        appName,
		"abc:env":         env,
		"abc:project":     project,
		"abc:region":      "us-central1",
		"abc:imageDigest": imageDigestIn(project),
		"abc:port":        fmt.Sprint(port),
		"abc:healthPath":  healthPath,
		"abc:memory":      memory,
	}
	for key, value := range extra {
		settings[key] = value
	}

	rendered, err := json.Marshal(settings)
	if err != nil {
		panic(fmt.Sprintf("render the staging stack's config: %v", err))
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
// registration and answers a Cloud Run service with the URI the provider
// reports, so the program runs end to end without a credential or a network
// call.
//
// It does not run resource transforms, because the SDK's mock monitor
// deliberately does not (pulumi's mocks.go: "the mock monitor does not run
// transforms"), and the deploy policy is one. The policy is exercised where it
// lives, with a monitor that does run them (pkg/appdeploy/policy_test.go).
type deployMonitor struct {
	// uri is the address this provider reports for a created service: the one
	// the environment it is standing in publishes on (serviceURIIn).
	uri     string
	created []createdResource
}

func (m *deployMonitor) NewResource(args pulumi.MockResourceArgs) (string, resource.PropertyMap, error) {
	state := make(resource.PropertyMap, len(args.Inputs)+1)
	for key, value := range args.Inputs {
		state[key] = value
	}
	if args.TypeToken == serviceType {
		state[resource.PropertyKey("uri")] = resource.NewStringProperty(m.uri)
	}

	m.created = append(m.created, createdResource{typeToken: args.TypeToken, name: args.Name, inputs: args.Inputs})
	return args.Name + "-id", state, nil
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
// exported, and the error the program returned.
func runProgram(t *testing.T, env string, extra map[string]string) (*deployMonitor, map[string]pulumi.Input, error) {
	t.Helper()

	t.Setenv(pulumi.EnvConfig, stackConfig(env, extra))

	monitor := &deployMonitor{uri: serviceURIIn(env)}
	var exports map[string]pulumi.Input
	err := pulumi.RunErr(func(ctx *pulumi.Context) error {
		if err := program(ctx); err != nil {
			return err
		}
		exports = ctx.GetCurrentExportMap()
		return nil
	}, pulumi.WithMocks(pulumiProject, env, monitor))
	return monitor, exports, err
}

// deploy runs the program for env and fails the test if it fails, for the tests
// whose subject is what a working deploy produces.
func deploy(t *testing.T, env string, extra map[string]string) (*deployMonitor, map[string]pulumi.Input) {
	t.Helper()

	monitor, exports, err := runProgram(t, env, extra)
	if err != nil {
		t.Fatalf("the program failed: %v", err)
	}
	return monitor, exports
}

// TestProgramDeploysTheConfiguredSite runs the program the way a release runs
// it — its own body, under the mock provider — and asserts what a deploy
// produces: the Cloud Run service the Spec describes, its public invoker
// binding, and the URL the program exports for whoever deployed it.
func TestProgramDeploysTheConfiguredSite(t *testing.T) {
	monitor, exports := deploy(t, staging, nil)

	// The service and its invoker binding, nothing else. The engine creates the
	// binding only after the service exists, so the order is not asserted.
	if want := []string{serviceType, iamMemberType}; !sameTypes(monitor.types(), want) {
		t.Errorf("the deployment created %v, want exactly %v", monitor.types(), want)
	}

	service := monitor.find(t, serviceType)
	assertServiceIdentity(t, service)
	assertServiceLabels(t, service)
	assertServiceLimits(t, service)
	assertContainer(t, service)
	assertPublicInvoker(t, monitor.find(t, iamMemberType))

	// The staging stack the repository ships has never been released, so its
	// config carries no deployedAt and the container is started with no
	// environment variables at all: a deploy must not invent a deploy time.
	if got := containerEnvs(t, service); len(got) != 0 {
		t.Errorf("the container is started with %v, want none: the stack's config records no deployedAt", got)
	}

	// The program exports the service's URL, which is what the release's health
	// check reads back out of the stack (scripts/release/lib.sh, up_stack).
	exported, ok := exports["url"]
	if !ok {
		t.Fatalf("the program exported no url; it exported %d outputs", len(exports))
	}
	url, ok := exported.(pulumi.StringOutput)
	if !ok {
		t.Fatalf("the program exported url as %T, want the service URL", exported)
	}
	urls := make(chan string, 1)
	url.ApplyT(func(url string) string { urls <- url; return url })
	select {
	case got := <-urls:
		if got != monitor.uri {
			t.Errorf("the exported url = %q, want the provider's URI %q", got, monitor.uri)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the url the program exported never resolved")
	}
}

// TestProdKeepsTheDefaultInstanceCap runs the same program against the prod
// stack -- the same deployment, abc:env prod -- and asserts the library's staging
// cap did not follow it into prod: prod keeps DefaultLimits' MaxScale of 3,
// because it takes one release at a time and its traffic is real. The cap is
// staging's alone, so a library change that applied it to every environment
// fails here.
func TestProdKeepsTheDefaultInstanceCap(t *testing.T) {
	monitor, _ := deploy(t, prod, nil)

	// This is the prod deployment and not a repeat of staging's: the service is
	// named <app>-<env> for the environment the stack config names.
	service := monitor.find(t, serviceType)
	if got := stringProp(t, service.inputs["name"], "the service's name"); got != serviceNameIn(prod) {
		t.Errorf("the service is named %q, want %q", got, serviceNameIn(prod))
	}

	scaling := objectProp(t, service.inputs["scaling"], "the service's scaling")
	if got := numberProp(t, scaling["maxInstanceCount"], "maxInstanceCount"); got != prodMaxScale {
		t.Errorf("the prod service's maxInstanceCount = %d, want the library's default %d", got, prodMaxScale)
	}
}

// TestProgramPassesTheDeployedAtConfigToTheContainer runs the program against a
// released stack -- one whose config carries the deployedAt a release recorded
// -- and asserts the container is started with that time as DEPLOYED_AT, the
// value the app reports as when this revision went live (src/lib/version.ts).
func TestProgramPassesTheDeployedAtConfigToTheContainer(t *testing.T) {
	monitor, _ := deploy(t, staging, map[string]string{pulumiProject + ":" + deployedAtKey: testDeployedAt})

	envs := containerEnvs(t, monitor.find(t, serviceType))
	if got := envs["DEPLOYED_AT"]; got != testDeployedAt {
		t.Errorf("the container's DEPLOYED_AT = %q, want the stack's deployedAt %q", got, testDeployedAt)
	}
	if len(envs) != 1 {
		t.Errorf("the container is started with %v, want DEPLOYED_AT and nothing else", envs)
	}
}

// TestBadDeployedAtFailsTheDeploy holds the value a release records to the shape
// the app can read: RFC 3339 in UTC. Every other shape fails the deploy, with a
// message naming the key and what is wrong with the value, and fails it before
// anything reaches the provider -- so a stack whose config carries a time this
// app cannot vouch for is not deployed at all, rather than deployed with a time
// the page would have to throw away.
func TestBadDeployedAtFailsTheDeploy(t *testing.T) {
	// What each value is refused for: a timestamp Go will not parse at all, or
	// one that parses but is not UTC, which is what the Z designator says.
	values := []struct{ name, value, want string }{
		{"empty", "", "RFC 3339"},
		{"whitespace", " " + testDeployedAt + " ", "RFC 3339"},
		{"an offset instead of Z", "2026-10-09T00:14:07+00:00", "UTC"},
		{"another zone", "2026-10-09T00:14:07-05:00", "UTC"},
		{"no zone", "2026-10-09T00:14:07", "RFC 3339"},
		{"a date", "2026-10-09Z", "RFC 3339"},
		{"the word for it", "yesterday", "RFC 3339"},
		{"an impossible time", "2026-13-45T99:99:99Z", "RFC 3339"},
	}
	for _, bad := range values {
		t.Run(bad.name, func(t *testing.T) {
			monitor, _, err := runProgram(t, staging, map[string]string{pulumiProject + ":" + deployedAtKey: bad.value})
			if err == nil {
				t.Fatalf("the program accepted deployedAt %q, want a refusal", bad.value)
			}
			if got := err.Error(); !strings.Contains(got, deployedAtKey) || !strings.Contains(got, bad.want) {
				t.Errorf("the program failed with %q, want a message naming %q and %q", got, deployedAtKey, bad.want)
			}
			if created := monitor.types(); len(created) != 0 {
				t.Errorf("the refused deploy created %v, want the refusal before anything is created", created)
			}
		})
	}
}

// assertServiceIdentity holds the service to the name and place the Spec names:
// <app>-<env> in the manifest's project and region.
func assertServiceIdentity(t *testing.T, service createdResource) {
	t.Helper()

	if service.name != serviceName {
		t.Errorf("the service resource is named %q, want %q (<name>-<env>)", service.name, serviceName)
	}
	if got := stringProp(t, service.inputs["name"], "the service's name"); got != serviceName {
		t.Errorf("the Cloud Run service is named %q, want %q", got, serviceName)
	}
	if got := stringProp(t, service.inputs["project"], "the service's project"); got != gcpProject {
		t.Errorf("the service is in project %q, want %q", got, gcpProject)
	}
	if got := stringProp(t, service.inputs["location"], "the service's region"); got != "us-central1" {
		t.Errorf("the service is in region %q, want %q", got, "us-central1")
	}
	// Teardown is part of the design (devops docs/design.md, section 8), and
	// deletion protection defaults to true, which would fail a destroy.
	if got := boolProp(t, service.inputs["deletionProtection"], "deletionProtection"); got {
		t.Error("the service keeps deletion protection on, which fails the teardown the design requires")
	}
}

// assertServiceLabels holds the service to the four labels the library injects,
// so an app cannot deploy a resource the patrol cannot attribute.
func assertServiceLabels(t *testing.T, service createdResource) {
	t.Helper()

	labels := stringMapProp(t, service.inputs["labels"], "the service's labels")
	want := map[string]string{
		"app":        appName,
		"env":        stack,
		"managed-by": managedByLabel,
		"owner":      ownerLabel,
	}
	for key, value := range want {
		if labels[key] != value {
			t.Errorf("the service's %q label = %q, want %q", key, labels[key], value)
		}
	}
	if len(labels) != len(want) {
		t.Errorf("the service carries %d labels, want exactly the four: %v", len(labels), labels)
	}
}

// assertServiceLimits holds the staging service to the cost posture the library
// applies to it: the one-instance ceiling staging is capped at, so a landing
// that redeploys it cannot multiply a bill, and the concurrency limit that comes
// with the posture. Prod's ceiling is asserted in its own test, where the prod
// deployment is.
func assertServiceLimits(t *testing.T, service createdResource) {
	t.Helper()

	scaling := objectProp(t, service.inputs["scaling"], "the service's scaling")
	if got := numberProp(t, scaling["maxInstanceCount"], "maxInstanceCount"); got != stagingMaxScale {
		t.Errorf("the staging service's maxInstanceCount = %d, want the library's staging cap %d", got, stagingMaxScale)
	}
	if got := numberProp(t, scaling["minInstanceCount"], "minInstanceCount"); got != 0 {
		t.Errorf("the service's minInstanceCount = %d, want 0: the posture is scale-to-zero", got)
	}

	template := objectProp(t, service.inputs["template"], "the service template")
	if got := numberProp(t, template["maxInstanceRequestConcurrency"], "maxInstanceRequestConcurrency"); got != 80 {
		t.Errorf("the service's maxInstanceRequestConcurrency = %d, want the default 80", got)
	}
	if got := stringProp(t, template["serviceAccount"], "the runtime service account"); got != runtimeAccount {
		t.Errorf("the service runs as %q, want the app's own runtime account %q", got, runtimeAccount)
	}
}

// assertContainer holds the container to the contract the deploy system relies
// on: the digest the release pinned, the port the server listens on, the path
// it answers the release's health check on, the memory the Spec asks for, and
// the billing mode that makes an idle instance cost nothing.
func assertContainer(t *testing.T, service createdResource) {
	t.Helper()

	template := objectProp(t, service.inputs["template"], "the service template")
	containers := arrayProp(t, template["containers"], "the template's containers")
	if len(containers) != 1 {
		t.Fatalf("the service has %d containers, want exactly 1", len(containers))
	}
	container := objectProp(t, containers[0], "the service's container")

	if got := stringProp(t, container["image"], "the container's image"); got != imageDigest {
		t.Errorf("the container's image = %q, want the digest the release pinned, %q", got, imageDigest)
	}

	declared := objectProp(t, container["ports"], "the container's ports")
	if got := numberProp(t, declared["containerPort"], "containerPort"); got != port {
		t.Errorf("the container listens on %d, want %d", got, port)
	}

	probe := objectProp(t, container["startupProbe"], "the container's startup probe")
	probeGet := objectProp(t, probe["httpGet"], "the startup probe's httpGet")
	if got := stringProp(t, probeGet["path"], "the startup probe's path"); got != healthPath {
		t.Errorf("the startup probe asks for %q, want %q", got, healthPath)
	}
	if got := numberProp(t, probeGet["port"], "the startup probe's port"); got != port {
		t.Errorf("the startup probe asks on port %d, want %d", got, port)
	}

	resources := objectProp(t, container["resources"], "the container's resources")
	if got := boolProp(t, resources["cpuIdle"], "the container's cpuIdle"); !got {
		t.Error("the container's resources leave cpuIdle false, want true: Cloud Run then bills an instance for its whole life, idle time included")
	}
	limits := stringMapProp(t, resources["limits"], "the container's limits")
	if got := limits["memory"]; got != memory {
		t.Errorf("the container's memory limit = %q, want %q", got, memory)
	}
}

// containerEnvs returns the environment variables the service's container is
// started with, as a name-to-value map. The library turns a Spec's EnvVars into
// the container's `envs`, one entry per variable in name order, and a Spec with
// no variables gets an empty list (appdeploy's internal/gcp.containerEnvs), so a
// container started with none carries `envs: []` and reads here as an empty map.
// A registration that omitted the key altogether would read the same way.
func containerEnvs(t *testing.T, service createdResource) map[string]string {
	t.Helper()

	template := objectProp(t, service.inputs["template"], "the service template")
	containers := arrayProp(t, template["containers"], "the template's containers")
	if len(containers) != 1 {
		t.Fatalf("the service has %d containers, want exactly 1", len(containers))
	}
	container := objectProp(t, containers[0], "the service's container")

	envs := make(map[string]string)
	declared, ok := container["envs"]
	if !ok {
		return envs
	}
	for i, item := range arrayProp(t, declared, "the container's envs") {
		env := objectProp(t, item, fmt.Sprintf("the container's envs[%d]", i))
		name := stringProp(t, env["name"], fmt.Sprintf("envs[%d] name", i))
		envs[name] = stringProp(t, env["value"], fmt.Sprintf("envs[%d] value", i))
	}
	return envs
}

// assertPublicInvoker holds the binding to the one the site needs: a public
// site has to be reachable by anyone, and the library grants exactly that.
func assertPublicInvoker(t *testing.T, member createdResource) {
	t.Helper()

	if got := stringProp(t, member.inputs["role"], "the invoker binding's role"); got != "roles/run.invoker" {
		t.Errorf("the invoker binding grants %q, want %q", got, "roles/run.invoker")
	}
	if got := stringProp(t, member.inputs["member"], "the invoker binding's member"); got != "allUsers" {
		t.Errorf("the invoker binding admits %q, want %q: the site is public", got, "allUsers")
	}
}

// TestProgramIsSmallEnough holds the program to the size the plan sets for an
// app's (devops docs/plan.md, bead B1.6), because every app repo carries a copy
// of it: main.go is maxProgramLines code lines or fewer, excluding imports.
// Comments and blank lines are not code an app author writes, so they do not
// count; the package clause and every code line do.
//
// main.go is the whole program, its helpers included, so the budget covers
// everything an app repo copies. Code moved into another file in this package is
// still program code: a change that needs more room raises this budget in the
// commit that needs it, rather than leaving the count.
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

// sameTypes reports whether got and want hold the same resource types, ignoring
// order.
func sameTypes(got, want []string) bool {
	g, w := slices.Clone(got), slices.Clone(want)
	slices.Sort(g)
	slices.Sort(w)
	return slices.Equal(g, w)
}

// The accessors below read one property out of a registration, failing the test
// with the property's name rather than panicking on a shape the SDK changed.

func objectProp(t *testing.T, value resource.PropertyValue, what string) resource.PropertyMap {
	t.Helper()
	if !value.IsObject() {
		t.Fatalf("%s is not an object: %#v", what, value)
	}
	return value.ObjectValue()
}

func stringProp(t *testing.T, value resource.PropertyValue, what string) string {
	t.Helper()
	if !value.IsString() {
		t.Fatalf("%s is not a string: %#v", what, value)
	}
	return value.StringValue()
}

func numberProp(t *testing.T, value resource.PropertyValue, what string) int {
	t.Helper()
	if !value.IsNumber() {
		t.Fatalf("%s is not a number: %#v", what, value)
	}
	return int(value.NumberValue())
}

func boolProp(t *testing.T, value resource.PropertyValue, what string) bool {
	t.Helper()
	if !value.IsBool() {
		t.Fatalf("%s is not a bool: %#v", what, value)
	}
	return value.BoolValue()
}

func arrayProp(t *testing.T, value resource.PropertyValue, what string) []resource.PropertyValue {
	t.Helper()
	if !value.IsArray() {
		t.Fatalf("%s is not an array: %#v", what, value)
	}
	return value.ArrayValue()
}

func stringMapProp(t *testing.T, value resource.PropertyValue, what string) map[string]string {
	t.Helper()
	fields := objectProp(t, value, what)
	values := make(map[string]string, len(fields))
	for key, field := range fields {
		values[string(key)] = stringProp(t, field, what+"."+string(key))
	}
	return values
}
