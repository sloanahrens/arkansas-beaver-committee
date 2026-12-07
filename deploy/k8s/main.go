// Command k8s is the Pulumi program the beaver site ships in deploy/k8s.
package main

import (
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi/config"

	"gt.local/devops/pkg/jobhost"
)

func main() { pulumi.Run(program) }

// program is main's body, kept apart so a test can run it against a mock.
func program(ctx *pulumi.Context) error {
	spec, target := appSpec(config.New(ctx, ""))
	result, err := jobhost.Run(ctx, spec, target)
	if err != nil {
		return err
	}
	ctx.Export("namespace", result.Namespace)
	return nil
}

// appSpec reads the site's spec from the stack config: the deploy tool pins
// image.app and sets env and kubeContext.
func appSpec(c *config.Config) (jobhost.Spec, jobhost.KindTarget) {
	spec := jobhost.Spec{
		App: c.Require("app"), Env: c.Require("env"), Tenant: "apps",
		Images: []jobhost.Image{{Name: "app", Ref: c.Require("image.app")}},
		Components: []jobhost.Component{{
			Name: "web", Image: "app", Kind: jobhost.KindService, Port: 8080,
			HealthPath: "/", Replicas: 1, CPU: "250m", Memory: "256Mi", Env: map[string]string{"PORT": "8080"},
		}},
	}
	return spec, jobhost.KindTarget{Kubeconfig: c.Get("kubeconfig"), Context: c.Require("kubeContext")}
}
