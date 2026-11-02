// Command deploy is this site's Pulumi program: it reads the deployment's
// settings from the stack config and hands them to the shared library,
// gt.local/devops/pkg/appdeploy, which creates the Firebase Hosting site the
// release publishes the static build to (devops docs/design.md, section 4).
//
// Every value here is configuration, not code. A release supplies none of them:
// the site is a project and a site ID, created once by the stack, and the
// release's publish step writes content into the site this program declares.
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
	result, err := appdeploy.RunStatic(ctx, appdeploy.StaticSpec{
		Name:    c.Require("name"),
		Env:     c.Require("env"),
		Project: c.Require("project"),
		SiteID:  c.Require("siteId"),
	})
	if err != nil {
		return err
	}
	ctx.Export("url", result.URL)
	return nil
}
