# Stem Splitter

Take any song and pull the vocals, drums, bass, and everything else apart onto their own
separate tracks. Handy for making a karaoke version, practicing along to just the drums,
grabbing a vocal for a remix, or just hearing a favorite song in a completely new way.

Try it right now, nothing to install: **https://stemsplitter-two.vercel.app**

Upload a song and you get four separate tracks back, ready to download. It's free. The
splitting happens in your browser, so your song never leaves your computer. The first time,
your browser downloads the splitter (about 170MB) and keeps it, so later songs start straight
away. How long a split takes depends on how fast your computer is.

## Already have Claude Code?

Paste these two lines in, once:

```
/plugin marketplace add TheBreeze92/stem-splitter
/plugin install stemsplitter@stem-splitter
```

From then on, just type `/stemsplitter` any time you want to use it. First time it'll take a
couple of minutes to quietly set itself up, every time after that it just opens.

## Want to run your own copy without Claude Code?

The steps below are for that. You don't need any of this to use the link above, it's only for
people who want their own private version running locally.

### On a Mac, easiest way

Double-click `start.command` in the main folder. First time, it quietly sets everything up on
its own, then opens the site. Every time after that it just opens straight away.
`stop.command` shuts it back down.

### By hand, on any computer

You need Node.js installed. In a terminal:

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000 and use it the same way you would the live site.

## Want to host your own copy for other people to use?

Put the `web` folder on any host that runs Next.js, like Vercel. You don't need a server for
the splitting, because each visitor's browser does its own.

## The `engine` folder

This is the older version, which splits songs on a server. It also takes YouTube links and
reads each song's BPM and key. The website no longer uses it. See `engine/README.md` if you want
to run it.
