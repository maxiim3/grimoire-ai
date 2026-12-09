# Open-source distribution through a public GitHub repo, local install in v1

The extension is published as a public open-source GitHub repository (MIT license) so anyone can use it across machines and contribute. In v1, distribution is local installation from the GitHub repo (`git clone && npm install && npm run dev`; the extension stays in Raycast after stopping the dev server) with no submission to the public Raycast Store for now. **Prompts** are embedded in the extension's assets rather than fetched live: no token required, works offline. Updating means `git pull` and relaunching.
