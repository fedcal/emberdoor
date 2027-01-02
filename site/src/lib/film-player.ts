// The wiring of the film player (components/Film.astro). What a key does, what is kept and how a time is
// written are in film.mjs. Nothing of the video is asked of the network until the person asks for it.
import { chapterAt, clock, keyAction, readChoices, SPEEDS, spoken, SUBTITLES, writeChoices } from './film.mjs';

type Lang = 'en' | 'it';
type Film = { video: string; silent: string; poster: string; subtitles: Record<Lang, string>; size: string; silentSize: string };
type IPhoneVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
const storage = () => localStorage;
const IDLE_MS = 3000;

export function player(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const section = root.closest<HTMLElement>('.film')!;
  const video = $<IPhoneVideo>('video');
  const lang = root.dataset.lang as Lang;
  const films: Record<Lang, Film> = JSON.parse(root.dataset.films!);
  const chapters: { start: number; name: Record<Lang, string> }[] = JSON.parse(root.dataset.chapters!);
  const words: Record<string, string> = JSON.parse(root.dataset.words!);
  const seconds = Number(root.dataset.seconds);
  const time = $<HTMLInputElement>('.film__time');
  const volume = $<HTMLInputElement>('[data-volume]');
  const subtitles = $<HTMLSelectElement>('[data-subtitles]');
  const speed = $<HTMLSelectElement>('[data-speed]');
  const language = $<HTMLSelectElement>('[data-language]');
  const button = (name: string) => $<HTMLButtonElement>(`[data-do="${name}"]`);
  const start = $<HTMLButtonElement>('.film__start');
  const error = $('[data-error]');
  let choices = readChoices(storage);
  let film = films[lang];
  /** The video was asked for: its files may be requested from now on. */
  let asked = false;
  /** A position waiting for the file that has it. */
  let pending: number | null = null;
  let idle = 0;

  const keep = (change: Partial<typeof choices>) => {
    choices = { ...choices, ...change };
    writeChoices(storage, choices);
  };
  const say = (text: string) => { $('[data-status]').textContent = text; };
  const fail = (message: string) => {
    $('[data-message]').textContent = message;
    error.hidden = false;
  };
  const position = () => pending ?? video.currentTime;

  function draw() {
    const now = position();
    const chapter = chapterAt(chapters, now);
    const end = Number.isFinite(video.duration) ? video.duration : seconds;
    time.value = String(Math.floor(now));
    time.setAttribute('aria-valuetext', `${spoken(now, lang)} ${words.of} ${spoken(end, lang)}, ${chapter.name[lang]}`);
    $('.film__played').style.width = `${Math.min(100, (now / end) * 100)}%`;
    $('[data-clock]').textContent = clock(now);
    $('[data-chapter]').textContent = chapter.name[lang];
    root.querySelectorAll<HTMLElement>('[data-at]').forEach((b) => {
      if (Number(b.dataset.at) === chapter.start) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }

  function buffered() {
    let until = 0;
    for (let i = 0; i < video.buffered.length; i += 1) {
      if (video.buffered.start(i) <= video.currentTime) until = Math.max(until, video.buffered.end(i));
    }
    $('.film__buffered').style.width = `${Math.min(100, (until / seconds) * 100)}%`;
  }

  function labels() {
    button('toggle').textContent = video.paused ? words.play : words.pause;
    button('music').textContent = video.muted ? words.musicOn : words.musicOff;
    button('fullscreen').textContent = document.fullscreenElement === root ? words.fullOff : words.full;
    button('pip').textContent = document.pictureInPictureElement === video ? words.pipOff : words.pip;
    volume.value = String(video.volume);
    volume.setAttribute('aria-valuetext', `${Math.round(video.volume * 100)}%`);
  }

  // The subtitles are written under the picture, so that they cover none of the film's own words. Where the
  // picture leaves the page (picture in picture, the iPhone's full screen) the browser draws them itself.
  let away = false;
  const caption = $('.film__caption');

  function write() {
    const track = [...video.textTracks].find((t) => t.mode === 'hidden');
    const cue = track?.activeCues?.[0] as VTTCue | undefined;
    caption.hidden = away || !track;
    caption.lang = track?.language ?? '';
    caption.textContent = cue ? cue.getCueAsHTML().textContent : '';
  }

  // A track that is not disabled is a track that is downloaded: none is before the video was asked for.
  function showSubtitles() {
    if (!asked) return;
    for (const track of video.textTracks) {
      track.mode = track.language !== choices.subtitles ? 'disabled' : away ? 'showing' : 'hidden';
      track.oncuechange = write;
    }
    write();
  }

  function leave(gone: boolean) {
    away = gone;
    showSubtitles();
    labels();
  }

  function begin() {
    asked = true;
    video.preload = 'auto';
    start.hidden = true;
    showSubtitles();
  }

  function play() {
    begin();
    error.hidden = true;
    video.play().catch((e: DOMException) => {
      // Another file was chosen while this one was starting: not a failure.
      if (e.name !== 'AbortError') fail(words.failed);
    });
  }
  const toggle = () => (video.paused ? play() : video.pause());

  function seek(to: number) {
    const at = Math.max(0, Math.min(seconds, to));
    if (video.readyState === 0) {
      pending = at;
      const loading = video.networkState === HTMLMediaElement.NETWORK_LOADING;
      begin();
      if (!loading) video.load();
    } else {
      pending = null;
      video.currentTime = at;
    }
    draw();
  }

  function tracks() {
    video.querySelectorAll('track').forEach((old) => {
      const track = old.cloneNode() as HTMLTrackElement;
      track.src = film.subtitles[track.srclang as Lang];
      track.addEventListener('error', () => fail(words.noSubtitles));
      track.addEventListener('load', write);
      old.replaceWith(track);
    });
  }

  function change(to: Lang) {
    const at = position();
    const playing = !video.paused && !video.ended;
    film = films[to];
    video.poster = film.poster;
    video.src = film.video;
    tracks();
    error.hidden = true;
    section.querySelectorAll<HTMLAnchorElement>('[data-download]').forEach((a) => { a.href = film.video; });
    section.querySelector<HTMLAnchorElement>('[data-silent]')!.href = film.silent;
    section.querySelectorAll('[data-size]').forEach((e) => { e.textContent = film.size; });
    section.querySelector('[data-silent-size]')!.textContent = film.silentSize;
    if (!asked) return;
    pending = at;
    video.load();
    showSubtitles();
    if (playing) play();
    draw();
  }

  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
    else {
      // The iPhone gives full screen to a video only, and only once it has its first data.
      if (video.readyState === 0) play();
      else video.webkitEnterFullscreen?.();
    }
  }

  function picture() {
    const leaving = document.pictureInPictureElement === video;
    if (!leaving && video.readyState === 0) return play();
    (leaving ? document.exitPictureInPicture() : video.requestPictureInPicture()).catch(() => {});
  }

  const actions: Record<string, () => void> = {
    toggle,
    back: () => seek(position() - 10),
    forward: () => seek(position() + 10),
    music: () => { video.muted = !video.muted; },
    fullscreen,
    pip: picture,
  };

  video.controls = false;
  video.muted = choices.muted;
  video.volume = choices.volume;
  video.defaultPlaybackRate = video.playbackRate = choices.speed;
  speed.value = String(choices.speed);
  subtitles.value = choices.subtitles;
  tracks();
  // The iPhone does not let a page set the volume: a slider that does nothing is taken away.
  const before = video.volume;
  video.volume = before === 0.5 ? 0.4 : 0.5;
  if (video.volume === before) volume.closest('label')!.hidden = true;
  video.volume = before;
  button('pip').hidden = !document.pictureInPictureEnabled;

  start.addEventListener('click', () => {
    // The button leaves: the focus goes to the one that now does its work.
    button('toggle').focus({ preventScroll: true });
    play();
  });
  video.addEventListener('click', toggle);
  root.querySelectorAll<HTMLButtonElement>('[data-do]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.do!]()));
  root.querySelectorAll<HTMLButtonElement>('[data-at]').forEach((b) => b.addEventListener('click', () => seek(Number(b.dataset.at))));
  time.addEventListener('input', () => seek(Number(time.value)));
  volume.addEventListener('input', () => {
    video.muted = false;
    video.volume = Number(volume.value);
  });
  subtitles.addEventListener('change', () => {
    keep({ subtitles: subtitles.value });
    error.hidden = true;
    showSubtitles();
  });
  speed.addEventListener('change', () => { video.defaultPlaybackRate = video.playbackRate = Number(speed.value); });
  language.addEventListener('change', () => change(language.value as Lang));

  video.addEventListener('play', () => { begin(); labels(); rest(); });
  video.addEventListener('pause', () => { labels(); rest(); });
  video.addEventListener('volumechange', () => {
    labels();
    keep({ muted: video.muted, volume: video.volume });
  });
  video.addEventListener('ratechange', () => {
    if (!SPEEDS.includes(video.playbackRate)) return;
    speed.value = String(video.playbackRate);
    keep({ speed: video.playbackRate });
  });
  video.addEventListener('loadedmetadata', () => {
    if (pending !== null) video.currentTime = pending;
    pending = null;
    draw();
  });
  video.addEventListener('timeupdate', draw);
  video.addEventListener('progress', buffered);
  video.addEventListener('error', () => { start.hidden = true; fail(words.failed); });
  video.addEventListener('seeked', write);
  video.addEventListener('enterpictureinpicture', () => leave(true));
  video.addEventListener('leavepictureinpicture', () => leave(false));
  video.addEventListener('webkitbeginfullscreen', () => leave(true));
  // The iPhone's own full screen has its own subtitle menu: what is chosen there is kept too.
  video.addEventListener('webkitendfullscreen', () => {
    const showing = [...video.textTracks].find((t) => t.mode === 'showing')?.language ?? 'off';
    if (SUBTITLES.includes(showing)) {
      subtitles.value = showing;
      keep({ subtitles: showing });
    }
    leave(false);
  });

  /** Shows the controls, and in full screen lets them leave again after a while. */
  function rest() {
    clearTimeout(idle);
    root.classList.remove('is-idle');
    if (video.paused) return;
    idle = window.setTimeout(() => root.classList.add('is-idle'), IDLE_MS);
  }
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) root.addEventListener(type, rest);
  document.addEventListener('fullscreenchange', () => { labels(); rest(); });

  // On the player only, so that a single letter does nothing anywhere else (WCAG 2.2 SC 2.1.4).
  root.addEventListener('keydown', (event) => {
    const t = event.target as HTMLElement;
    const on = t === time ? 'timeline' : t === volume ? 'volume' : t.matches('select') ? 'select' : t.matches('button, a, summary') ? 'control' : 'player';
    const action = keyAction(event, on);
    if (!action) return;
    event.preventDefault();
    if (action.do === 'toggle') {
      say(video.paused ? words.playing : words.paused);
      toggle();
    } else if (action.do === 'seek' || action.do === 'part') {
      seek(action.do === 'seek' ? position() + action.by! : seconds * action.share!);
      if (on !== 'timeline') say(spoken(position(), lang));
    } else if (action.do === 'volume') {
      video.muted = false;
      video.volume = Math.max(0, Math.min(1, Math.round((video.volume + action.by!) * 10) / 10));
      say(`${words.volume} ${Math.round(video.volume * 100)}%`);
    } else if (action.do === 'music') {
      video.muted = !video.muted;
      say(video.muted ? words.musicOff : words.musicOn);
    } else if (action.do === 'subtitles') {
      subtitles.value = SUBTITLES[(SUBTITLES.indexOf(choices.subtitles) + 1) % SUBTITLES.length];
      subtitles.dispatchEvent(new Event('change'));
      say(`${words.subtitles}: ${subtitles.selectedOptions[0].textContent}`);
    } else if (action.do === 'fullscreen') fullscreen();
  });

  labels();
  draw();
}
