const BAR_WEIGHTS = [0.45, 0.72, 0.95, 1, 0.88, 0.65, 0.42];

export function VoiceStage({ voice }) {
  const {
    on,
    phase,
    muted,
    userCaption,
    botCaption,
    toolLabel,
    micLevel,
    speakerLevel,
    error,
    stop,
    toggleMute,
    clearError,
  } = voice;

  if (!on && !error) return null;

  if (!on && error) {
    return (
      <div className="voice-stage error" role="alert">
        <span>{error}</span>
        <button type="button" className="voice-dismiss" onClick={clearError} aria-label="Dismiss voice error">
          ×
        </button>
      </div>
    );
  }

  const isSpeaking = phase === 'speaking';
  const isHearing = phase === 'hearing';
  const isThinking = phase === 'thinking';
  const activeLevel = isSpeaking ? speakerLevel : muted ? 0 : micLevel;

  const stateLabel = muted
    ? 'Microphone muted'
    : isSpeaking
      ? 'Study Buddy is speaking'
      : isThinking
        ? toolLabel || 'Thinking…'
        : isHearing
          ? 'Hearing you…'
          : phase === 'connecting'
            ? 'Connecting…'
            : 'Listening to you…';

  const stateHint = isSpeaking
    ? 'Speak anytime to interrupt'
    : muted
      ? 'Unmute to speak'
      : 'Live audio connected · Speak naturally';

  return (
    <section className={`voice-stage ${phase}${muted ? ' muted' : ''}`} aria-live="polite">
      <div className="voice-orb-wrap">
        <div
          className="voice-orb"
          style={{ transform: `scale(${1 + activeLevel * 0.24})` }}
          aria-hidden="true"
        >
          <span className="voice-orb-icon">{isSpeaking ? '✳' : muted ? '🔇' : '🎙️'}</span>
        </div>
        <div className="voice-bars" aria-hidden="true">
          {BAR_WEIGHTS.map((weight, idx) => {
            const height = isThinking
              ? 35 + ((idx % 3) * 18)
              : Math.max(18, Math.min(100, 18 + activeLevel * weight * 82));
            return <span key={idx} className="voice-bar" style={{ height: `${height}%` }} />;
          })}
        </div>
      </div>

      <div className="voice-transcript">
        <div className="voice-status-row">
          <span className="voice-badge">
            <span className="voice-dot" aria-hidden="true" />
            {stateLabel}
          </span>
          <span className="voice-hint">{stateHint}</span>
        </div>

        <div className="voice-lines">
          {userCaption && (
            <p className="voice-line user">
              <strong>You:</strong> {userCaption}
            </p>
          )}
          <p className="voice-line bot">
            {botCaption || (isHearing ? 'Listening closely…' : 'Ask anything about your notes out loud.')}
          </p>
        </div>
      </div>

      <div className="voice-controls">
        <button
          type="button"
          className={muted ? 'voice-ctrl active' : 'voice-ctrl'}
          onClick={toggleMute}
          aria-pressed={muted}
          title={muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {muted ? 'Unmute' : 'Mute'}
        </button>
        <button
          type="button"
          className="voice-ctrl stop"
          onClick={stop}
          title="End live voice session"
        >
          End
        </button>
      </div>
    </section>
  );
}
