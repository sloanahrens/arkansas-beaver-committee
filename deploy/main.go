// Command deploy is this site's Pulumi program: it reads the deployment's
// settings from the stack config and hands them to the shared library,
// gt.local/devops/pkg/appdeploy, the same shape that module's examples/app
// shows (docs/design.md, section 4).
//
// Every value here is configuration, not code. A release changes exactly two of
// them: imageDigest, which scripts/release/lib.sh pins in the stack before the
// preview, and the optional deployedAt, the UTC time the release records there
// when it applies a new image (the devops repository's lib.sh,
// set_deployed_at_config; this repository's copy of scripts/release is re-pinned
// to carry it). The rest describe the deployment and live in Pulumi.<env>.yaml
// (docs/plan.md, bead B4.5's app-side equivalent).
package main

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi/config"

	"gt.local/devops/pkg/appdeploy"
)

func main() { pulumi.Run(program) }

// program is main's body, kept apart from main so the test can run it against a
// mock provider instead of a cloud (see main_test.go).
func program(ctx *pulumi.Context) error {
	c := config.New(ctx, "")
	vars, err := envVars(c)
	if err != nil {
		return err
	}
	spec := appdeploy.Spec{Name: c.Require("name"), Env: c.Require("env"), Project: c.Require("project"),
		Region: c.Require("region"), ImageDigest: c.Require("imageDigest"), Port: c.GetInt("port"),
		HealthPath: c.Require("healthPath"), Memory: c.Get("memory"), EnvVars: vars}
	result, err := appdeploy.Run(ctx, spec)
	if err != nil {
		return err
	}
	ctx.Export("url", result.URL)
	return nil
}

// envVars is the plain configuration the container is started with, and a
// deployed stack's whole complement of it: the optional setting deployedAt,
// which the running app reads back as DEPLOYED_AT and reports as when this
// revision went live (src/lib/version.ts).
//
// A stack carrying no deployedAt -- one never released, or an apply whose image
// did not change and which therefore records nothing -- starts the container
// with no variables at all. "No deploy time" has one spelling here rather than
// two: an empty DEPLOYED_AT would be a value the app has to throw away.
//
// A value that is present is checked before it is handed on, so a bad one fails
// the deploy rather than reaching the app. The app tells a viewer when the
// revision they are looking at went live, and a time it cannot vouch for is
// worse than one it never had.
func envVars(c *config.Config) (map[string]string, error) {
	deployedAt, err := c.Try("deployedAt")
	if errors.Is(err, config.ErrMissingVar) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if err := checkDeployedAt(deployedAt); err != nil {
		return nil, err
	}
	return map[string]string{"DEPLOYED_AT": deployedAt}, nil
}

// checkDeployedAt refuses anything but the shape the release flow writes: RFC
// 3339 in UTC with the Z designator, as 2026-10-09T00:14:07Z. The release side
// checks the same shape before it writes the value (is_rfc3339_utc, same file as
// set_deployed_at_config), but a stack's config can also be set by hand, and a
// hand-set value is one no release stands behind.
//
// Go's parser refuses the one value RFC 3339 allows outside 0-59, a leap second
// written :60, which the release side's check accepts. `date -u` never produces
// one, so the two agree on everything a release can write.
func checkDeployedAt(value string) error {
	if _, err := time.Parse(time.RFC3339, value); err != nil {
		return fmt.Errorf("deployedAt %q is not an RFC 3339 timestamp like 2026-10-09T00:14:07Z", value)
	}
	if !strings.HasSuffix(value, "Z") {
		return fmt.Errorf("deployedAt %q is not UTC: a deploy time is an RFC 3339 timestamp in UTC, like 2026-10-09T00:14:07Z", value)
	}
	return nil
}
