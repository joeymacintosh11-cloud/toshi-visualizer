# Producer tag: manual testing checklist

Automated tests: `npm test` (the mixing tests need ffmpeg). Run through this list in a real browser before a release.

**Setup:** the default tag is `local-assets/toshi-producer-tag.mp3`. That folder is gitignored, so keep a backup elsewhere. Use beats that don't already have the tag printed in from FL Studio.

## Preview
- [ ] On load, Producer Tag shows "Toshi default" and is enabled.
- [ ] Upload a beat and press Play: the tag plays once, at the start time.
- [ ] Pause during the tag: it stops. Play again: it carries on from the same point.
- [ ] Seek into the middle of a tag, seek past it, and press Restart several times: only one tag is ever heard.
- [ ] Volume changes are heard immediately. At 0% the tag is silent.
- [ ] Repeat mode plays the tag at the chosen interval until the beat ends.
- [ ] Turning the tag off mid-play silences it; the beat carries on.
- [ ] The visuals react to the beat only, not to the tag.

## Replacing the tag
- [ ] Replace Tag accepts an MP3 and a WAV, and "Use default" switches back.
- [ ] A non-audio file shows an error and keeps the current tag.

## Export
- [ ] Export with the tag on: it plays at the same times as in the preview, once each.
- [ ] The video is the same length as the beat.
- [ ] A loud, mastered beat with the tag at 150% has no audible crackle.
- [ ] Export with the tag off: only the beat is heard.
- [ ] Export one full-length song.

## Missing tag and privacy
- [ ] Rename `local-assets/` temporarily and reload: a note appears, and preview and export still work. Rename it back.
- [ ] `git status` never lists the tag.
- [ ] After `npm run build`, `dist/` contains no audio.
