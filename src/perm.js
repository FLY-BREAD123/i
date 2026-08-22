/** 권한 판별 헬퍼 */
const { PermissionFlagsBits } = require('discord.js');
const { ROLES, ECONOMY } = require('../config');
const store = require('./store');

const STAFF_KEYS   = ROLES.filter(r => r.staff || r.manager || r.admin).map(r => r.key);
const MANAGE_KEYS  = ROLES.filter(r => r.manager || r.admin).map(r => r.key);
const TRAINER_KEYS = ROLES.filter(r => r.trainer).map(r => r.key);
const SELF_KEYS    = ROLES.filter(r => r.self).map(r => r.key);
const TIER_ROLES   = ROLES.filter(r => r.tier !== undefined && r.key !== 'verified');

function hasAny(member, keys) {
  const db = store.g(member.guild.id);
  return keys.some(k => db.roles[k] && member.roles.cache.has(db.roles[k]));
}

const isStaff   = m => m.permissions.has(PermissionFlagsBits.Administrator) || hasAny(m, STAFF_KEYS);
const isManager = m => m.permissions.has(PermissionFlagsBits.Administrator) || hasAny(m, MANAGE_KEYS);
const isTrainer = m => m.permissions.has(PermissionFlagsBits.Administrator) || hasAny(m, TRAINER_KEYS);

/** 직급에 따른 시급 (가장 높은 직급 기준) */
function wageOf(member) {
  const db = store.g(member.guild.id);
  for (const r of ROLES) {
    const w = ECONOMY.wage[r.key];
    if (w !== undefined && db.roles[r.key] && member.roles.cache.has(db.roles[r.key])) return w;
  }
  return 0;
}
/** 직급 표시명 */
function jobOf(member) {
  const db = store.g(member.guild.id);
  for (const r of ROLES) {
    if ((r.staff || r.manager || r.admin) && db.roles[r.key] && member.roles.cache.has(db.roles[r.key])) return r.name;
  }
  return '미배정';
}
/** 현재 회원권 등급 키 */
function tierOf(member) {
  const db = store.g(member.guild.id);
  for (const r of TIER_ROLES.slice().sort((a, b) => b.tier - a.tier)) {
    if (db.roles[r.key] && member.roles.cache.has(db.roles[r.key])) return r.key;
  }
  return null;
}

module.exports = {
  STAFF_KEYS, MANAGE_KEYS, TRAINER_KEYS, SELF_KEYS, TIER_ROLES,
  hasAny, isStaff, isManager, isTrainer, wageOf, jobOf, tierOf,
};
