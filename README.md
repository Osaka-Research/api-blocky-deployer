# API Blockcraft

A blocky, local-first setup tool for deploying a GitHub project to Vercel or Render and attaching service API keys as production environment variables.

GitHub Pages: [API Blockcraft](https://osaka-research.github.io/api-blocky-deployer/). Pages hosts the static interface; use the local launcher below to run the deploy API.

## Start the tool

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). If that port is busy, use `PORT=4174 npm start` and open port 4174.

## Deploy a project

1. Choose **Vercel** or **Render** in the **Server Block**. Connect your GitHub account to that provider and make sure the source repository is available there.
2. Create an API key for the selected provider. Render keys need permission to create services in the workspace.
3. Paste the key into the **Server Block**. Choose a project name, GitHub repository, and branch under **World settings**. For Render, a workspace ID is only needed if the API key has access to multiple workspaces.
4. Add any number of service blocks. Each key needs a unique environment variable name. Supabase blocks can also include the project URL.
5. Select **Deploy stack**. Blocky Craft creates a Vercel project or Render Node web service, connects the GitHub source, attaches service keys to its environment, and starts the build. Render services need a working start command such as `npm start`.

The current GitHub branch is what gets deployed; push local changes before deploying. Creating a service requires Git access to the selected repository. Vercel's [project API](https://vercel.com/docs/projects/managing-projects) and Render's [service API](https://api-docs.render.com/reference/create-service) document service creation.

## Credentials

The tool does not write credentials to files, browser storage, logs, or a database. The hosting API key remains in tab memory and is sent to the server only when you deploy. Service keys are sent to the selected provider only when you choose deployment. **Reset** removes the values from the page. GitHub Pages alone cannot run the deploy API endpoint; host the app on Vercel or Render if you want a public copy with deployment enabled.

Render's free web services can sleep after 15 minutes without traffic, so the first request after that may take about a minute to wake up. See [Render's free service limits](https://render.com/docs/free).
