// Command deploy is this site's Pulumi program: it reads the deployment's
// settings from the stack config and hands them to the shared library,
// gt.local/devops/pkg/appdeploy, the same shape that module's examples/app
// shows (docs/design.md, section 4).
//
// Every value here is configuration, not code. A release changes exactly one of
// them, imageDigest, which scripts/release/lib.sh pins in the stack before the
// preview; the rest describe the deployment and live in Pulumi.<env>.yaml
// (docs/plan.md, bead B4.5's app-side equivalent).
package main

import (
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi/config"

	"gt.local/devops/pkg/appdeploy"
)

func main() { pulumi.Run(program) }

// program is main's body, kept apart from main so the test can run it against a
// mock provider instead of a cloud (see main_test.go).
func program(ctx *pulumi.Context) error {
	c := config.New(ctx, "")
	spec := appdeploy.Spec{Name: c.Require("name"), Env: c.Require("env"), Project: c.Require("project"),
		Region: c.Require("region"), ImageDigest: c.Require("imageDigest"), Port: c.GetInt("port"),
		HealthPath: c.Require("healthPath"), Memory: c.Get("memory")}
	result, err := appdeploy.Run(ctx, spec)
	if err != nil {
		return err
	}
	ctx.Export("url", result.URL)
	return nil
}
