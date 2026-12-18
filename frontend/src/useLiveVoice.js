import { useEffect, useRef, useState } from 'react';

const VOICE_URL = 'ws://localhost:8000/voice';

// Turns microphone numbers (-1 to 1) into 16-bit sound bytes for Gemini
function toPCM16(samples) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 0x7fff;
  }
  return pcm.buffer;
}

export function useLiveVoice({ onTurnComplete } = {}) {
  const [on, setOn] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | connecting | listening | hearing | thinking | speaking
  const [muted, setMuted] = useState(false);
  const [userCaption, setUserCaption] = useState('');
  const [botCaption, setBotCaption] = useState('');
  const [toolLabel, setToolLabel] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [speakerLevel, setSpeakerLevel] = useState(0);
  const [error, setError] = useState('');

  const live = useRef({});
  const mutedRef = useRef(false);
  const hearingTimer = useRef(null);
  const userTurnText = useRef('');
  const botTurnText = useRef('');
  const onTurnRef = useRef(onTurnComplete);

  useEffect(() => {
    onTurnRef.current = onTurnComplete;
  }, [onTurnComplete]);

  useEffect(() => () => stop(false), []);

  function toggleMute() {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) setMicLevel(0);
      return next;
    });
  }

  // 1. Microphone -> backend, 0.1 seconds at a time
  async function startMic(ws) {
    const micCtx = new AudioContext({ sampleRate: 16000 });
    await micCtx.audioWorklet.addModule('/mic-processor.js');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const worklet = new AudioWorkletNode(micCtx, 'mic-processor');
    micCtx.createMediaStreamSource(stream).connect(worklet);
    let saved = [];

    worklet.port.onmessage = (e) => {
      if (mutedRef.current) return;
      const chunk = e.data;
      saved.push(...chunk);

      if (saved.length >= 1600 && ws.readyState === WebSocket.OPEN) {
        let sum = 0;
        for (let i = 0; i < saved.length; i++) sum += saved[i] * saved[i];
        const rms = Math.sqrt(sum / saved.length);
        const level = Math.min(1, rms * 8);
        setMicLevel(level);

        if (rms > 0.022) {
          setPhase((p) => (p === 'speaking' || p === 'thinking' ? p : 'hearing'));
          clearTimeout(hearingTimer.current);
          hearingTimer.current = setTimeout(() => {
            setPhase((p) => (p === 'hearing' ? 'listening' : p));
          }, 550);
        }

        ws.send(toPCM16(saved));
        saved = [];
      }
    };

    return { micCtx, stream };
  }

  // 2. Backend -> speakers: play each piece right after the last one
  function startSpeaker(ws) {
    const speakerCtx = new AudioContext({ sampleRate: 24000 });
    let playAt = 0;
    let playing = [];
    let newUserTurn = true;
    let newBotTurn = true;

    ws.onmessage = (e) => {
      if (typeof e.data === 'string') {
        const msg = JSON.parse(e.data);
        if (msg.type === 'user_caption') {
          const nextUser = newUserTurn ? msg.text : userTurnText.current + msg.text;
          userTurnText.current = nextUser;
          setUserCaption(nextUser);
          newUserTurn = false;
        }
        if (msg.type === 'tool') {
          setPhase('thinking');
          setToolLabel(msg.name === 'search_notes' ? 'Searching your notes…' : `Using ${msg.name}…`);
        }
        if (msg.type === 'caption') {
          const nextBot = newBotTurn ? msg.text : botTurnText.current + msg.text;
          botTurnText.current = nextBot;
          setBotCaption(nextBot);
          setToolLabel('');
          newBotTurn = false;
        }
        if (msg.type === 'done') {
          const spokenQ = userTurnText.current.trim();
          const spokenA = botTurnText.current.trim();
          if (spokenA) {
            onTurnRef.current?.({ userText: spokenQ, botText: spokenA });
          }
          newUserTurn = true;
          newBotTurn = true;
          userTurnText.current = '';
          botTurnText.current = '';
          setToolLabel('');
          if (playing.length === 0) {
            setSpeakerLevel(0);
            setPhase('listening');
          }
        }
        if (msg.type === 'interrupted') {
          playing.forEach((s) => s.stop());
          playing = [];
          playAt = 0;
          newBotTurn = true;
          botTurnText.current = '';
          setSpeakerLevel(0);
          setToolLabel('');
          setPhase('listening');
        }
        if (msg.type === 'error') {
          setError(msg.text || 'Voice connection error.');
          stop(true);
        }
        return;
      }

      const pcm = new Int16Array(e.data);
      let sum = 0;
      const sound = speakerCtx.createBuffer(1, pcm.length, 24000);
      const channel = sound.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) {
        const sample = pcm[i] / 0x8000;
        channel[i] = sample;
        sum += sample * sample;
      }

      const level = Math.min(1, Math.sqrt(sum / Math.max(1, pcm.length)) * 6);
      setSpeakerLevel(level);
      setPhase('speaking');
      setToolLabel('');

      const source = speakerCtx.createBufferSource();
      source.buffer = sound;
      source.connect(speakerCtx.destination);
      playAt = Math.max(playAt, speakerCtx.currentTime);
      source.start(playAt);
      playAt += sound.duration;
      playing.push(source);

      source.onended = () => {
        playing = playing.filter((s) => s !== source);
        if (playing.length === 0) {
          setSpeakerLevel(0);
          setPhase((p) => (p === 'speaking' ? 'listening' : p));
        }
      };
    };

    return speakerCtx;
  }

  function stop(keepError = false) {
    clearTimeout(hearingTimer.current);
    const { ws, micCtx, speakerCtx, stream } = live.current;
    live.current = {};
    ws?.close();
    stream?.getTracks().forEach((t) => t.stop());
    if (micCtx && micCtx.state !== 'closed') micCtx.close();
    if (speakerCtx && speakerCtx.state !== 'closed') speakerCtx.close();
    mutedRef.current = false;
    userTurnText.current = '';
    botTurnText.current = '';
    setMuted(false);
    setOn(false);
    setPhase('idle');
    setUserCaption('');
    setBotCaption('');
    setToolLabel('');
    setMicLevel(0);
    setSpeakerLevel(0);
    if (!keepError) setError('');
  }

  // 3. Start or stop everything
  async function start() {
    setError('');
    setUserCaption('');
    setBotCaption('');
    setToolLabel('');
    setPhase('connecting');

    const ws = new WebSocket(VOICE_URL);
    ws.binaryType = 'arraybuffer';
    const speakerCtx = startSpeaker(ws);
    live.current = { ws, speakerCtx };

    ws.onopen = () => {
      setPhase('listening');
    };

    try {
      const { micCtx, stream } = await startMic(ws);
      live.current = { ws, speakerCtx, micCtx, stream };
    } catch (err) {
      setError(`Microphone problem: ${err.message}`);
      stop(true);
      return;
    }

    ws.onerror = () => {
      setError('Could not connect to the voice server on port 8000.');
      stop(true);
    };
    ws.onclose = () => stop(true);
    if (ws.readyState > WebSocket.OPEN) {
      stop(true);
      return;
    }
    setOn(true);
  }

  return {
    on,
    phase,
    muted,
    userCaption,
    botCaption,
    toolLabel,
    micLevel,
    speakerLevel,
    error,
    start,
    stop: () => stop(false),
    toggleMute,
    clearError: () => setError(''),
  };
}

