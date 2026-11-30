# API Blockcraft

A blocky, local-first setup tool for deploying a GitHub project to Vercel and attaching service API keys as encrypted production environment variables.

GitHub Pages: [API Blockcraft](https://osaka-research.github.io/api-blocky-deployer/). Pages hosts the static interface; use the local launcher below to run the deploy API.

## Start the tool

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). If that port is busy, use `PORT=4174 npm start` and open port 4174.

## Deploy a project

1. Connect your GitHub account to Vercel and make sure the source repository is available to Vercel.
2. Create a Vercel access token with permission to create projects.
3. Add the Vercel token in the **Server Block**. Choose the new Vercel project name, GitHub repository, and branch. Set install, build, and output folder values to match that repository.
4. Add any number of service blocks. Each key needs a unique environment variable name. Supabase blocks can also include the project URL.
5. Select **Deploy my stack to Vercel**. The local server sends the token to Vercel for project creation, attaches the GitHub source, adds service keys as encrypted production variables, and requests a production deployment. Vercel provides the project URL.

The current GitHub branch is what gets deployed; push local changes before deploying. Creating a project requires Git access to the selected repository. Vercel's project and deployment APIs document [project creation](https://vercel.com/docs/projects/managing-projects) and [deployment creation](https://vercel.com/docs/rest-api/deployments/create-a-new-deployment).

## Credentials

The tool does not write credentials to files, browser storage, logs, or a database. The Vercel access token remains in tab memory and is sent to the local server only when you deploy; the server forwards it to Vercel. Service keys are sent to Vercel only when you choose deployment. **Clear stack** removes the values from the page. For a public, hosted copy of this tool, deploy this repository to Vercel; GitHub Pages alone cannot run the deploy API endpoint.

This first version supports Vercel. Other hosting providers can be added as separate provider blocks later.
