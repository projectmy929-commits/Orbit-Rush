export const SHADOW_POWER_DEFINITIONS = Object.freeze({
  shadowKing: Object.freeze({ id: 'shadowKing', label: 'SHADOW KING', icon: '👑', duration: 6, cooldown: 30, description: 'गोण्डों की chase रोकता है और बॉस के नए संकेत थामता है।' }),
  shadowVeil: Object.freeze({ id: 'shadowVeil', label: 'SHADOW VEIL', icon: '🌑', duration: 5, cooldown: 24, description: 'कुछ सेकंड तक पीछा करने वाले तुम्हें पकड़ नहीं पाते।' }),
  phantomDecoy: Object.freeze({ id: 'phantomDecoy', label: 'PHANTOM DECOY', icon: '👤', duration: 4.5, cooldown: 22, description: 'भ्रमित छाया गोण्डों को दूसरी lane की ओर खींचती है।' }),
  darkPulse: Object.freeze({ id: 'darkPulse', label: 'DARK PULSE', icon: '✦', duration: 0.7, cooldown: 18, description: 'छाया की लहर chase gap बढ़ाती और आने वाले drum संकेत हटाती है।' })
});

export function createShadowPowerState() {
  return {
    active: Object.fromEntries(Object.keys(SHADOW_POWER_DEFINITIONS).map(id => [id, 0])),
    cooldowns: Object.fromEntries(Object.keys(SHADOW_POWER_DEFINITIONS).map(id => [id, 0]))
  };
}

export function activateShadowPower(state, id) {
  const definition = SHADOW_POWER_DEFINITIONS[id];
  if (!definition || !state?.active || !state?.cooldowns) return { activated: false, reason: 'unknown', state };
  if (state.cooldowns[id] > 0) return { activated: false, reason: 'cooldown', state };
  if (state.active[id] > 0) return { activated: false, reason: 'active', state };
  return {
    activated: true,
    reason: 'activated',
    state: {
      active: { ...state.active, [id]: definition.duration },
      cooldowns: { ...state.cooldowns, [id]: definition.cooldown }
    }
  };
}

export function tickShadowPowerState(state, deltaSeconds) {
  if (!state?.active || !state?.cooldowns) return createShadowPowerState();
  const dt = Math.max(0, Math.min(1, Number(deltaSeconds) || 0));
  const reduce = values => Object.fromEntries(
    Object.entries(values).map(([id, time]) => [id, Math.max(0, Number(time) - dt)])
  );
  return { active: reduce(state.active), cooldowns: reduce(state.cooldowns) };
}

export function getShadowPowerStatus(state, id) {
  if (!SHADOW_POWER_DEFINITIONS[id] || !state?.active || !state?.cooldowns) {
    return { active: false, remaining: 0, cooldown: 0, ready: false, label: 'UNAVAILABLE' };
  }
  const remaining = Math.max(0, Number(state.active[id]) || 0);
  const cooldown = Math.max(0, Number(state.cooldowns[id]) || 0);
  return {
    active: remaining > 0,
    remaining,
    cooldown,
    ready: remaining <= 0 && cooldown <= 0,
    label: remaining > 0 ? remaining.toFixed(1) + 's' : cooldown > 0 ? 'CD ' + Math.ceil(cooldown) : 'READY'
  };
}
