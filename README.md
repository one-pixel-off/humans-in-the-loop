# HITL website hackathon

This is the shortened Humans in the Loop v2 prototype. The **How it works** sequence runs through Quick Scan, Executive Workshops, and AI Strategic Leadership. The third step is the final screen. Quick Scan uses the round scanner.

## Run locally

```sh
git clone https://github.com/Halo-Lab-Projects/HITL.git
cd HITL
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local preview](http://127.0.0.1:8080/#how-it-works) and scroll into the first step. The site runs from static files with Python 3. You can also use **Code → Download ZIP**, extract it, open a terminal in the extracted folder, and run the same Python command.

## Build an experiment

Participants use read access to download the shared baseline. In a clone, start a local branch from `main`. Use your name and a short description, for example `hackathon/anna-workshops-device`. If you downloaded a ZIP, edit the extracted files directly.

```sh
git switch main
git pull --ff-only
git switch -c hackathon/your-name-idea
```

Pick one section or interaction and get it to a state the team can try. You could design a new object for step two or three, explore the transition between steps, or rethink the layout on mobile. Use `index.html` for content, `page.css` and `page.js` for the scroll sequence, and `assets/` for images and fonts. `scene.css` and `scene.js` handle the opening scene.

## Share your result

Share a ZIP of your edited site in the hackathon channel. Include a screenshot or short recording, one sentence on what you tested, and the steps to reproduce it locally. Check desktop and mobile before the demo.

If you're working in a clone, commit your changes and new assets on your local branch first, then create the ZIP from that commit:

```sh
git archive --format=zip -o ../hitl-your-name-idea.zip HEAD
```
