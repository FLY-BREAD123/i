/**
 * ============================================================================
 *  OLYMPUS FITNESS  ·  FiveM 기업(헬스장) 전용 디스코드 자동 세팅 봇
 *  ---------------------------------------------------------------------------
 *  이 파일 하나만 고치면 서버 이름 · 채널 · 역할 · 색상 · 요금까지 전부 바뀝니다.
 *  코드(src 폴더)는 건드릴 필요 없습니다.
 * ============================================================================
 */

// ────────────────────────────────────────────────────────────────────────────
//  1. 브랜드 / 테마  (노랑 · 골드 럭셔리 톤)
// ────────────────────────────────────────────────────────────────────────────
const BRAND = {
  name: 'OLYMPUS FITNESS',          // 헬스장 상호
  shortName: 'OLYMPUS',
  slogan: '한계를 넘는 자들의 공간',
  location: 'Los Santos · Vinewood Blvd 1',
  businessHours: '24시간 연중무휴 (프론트 08:00 ~ 24:00)',
  footer: 'OLYMPUS FITNESS CLUB · LS Business No. 2087-11',

  // 임베드 좌측 색상 띠
  color:        0xF5C518,  // 메인 골드
  colorSoft:    0xFFE082,  // 밝은 노랑
  colorDeep:    0xC9A227,  // 딥 골드
  colorSuccess: 0xE2B714,
  colorDanger:  0xB3261E,
  colorNeutral: 0x2B2D31,

  // 배너/썸네일 이미지 URL (비워두면 표시 안 함)
  bannerUrl: '',
  logoUrl: '',
};

// 임베드에서 반복해서 쓰는 장식용 구분선
const DIVIDER = '─────────────────────────────';

// ────────────────────────────────────────────────────────────────────────────
//  2. 역할 (위에 있을수록 높은 권한)
//     key       : 코드에서 부르는 이름 (바꾸지 마세요)
//     name      : 실제 서버에 표시될 이름 (자유롭게 수정)
//     color     : 역할 색상
//     hoist     : 멤버 목록에서 따로 분리 표시
//     separator : 장식용 구분선 역할 (권한 없음)
//     admin     : 관리자 권한 부여
// ────────────────────────────────────────────────────────────────────────────
const ROLES = [
  { key: 'sep_exec',   name: '━━━━  경영진  ━━━━', separator: true },
  { key: 'ceo',        name: '⚜️ 대표이사',        color: 0xFFD700, hoist: true, admin: true },
  { key: 'vice',       name: '🥇 부대표',          color: 0xF5C518, hoist: true, manager: true },
  { key: 'gm',         name: '🧿 총괄매니저',      color: 0xEFBF04, hoist: true, manager: true },
  { key: 'manager',    name: '🏅 매니저',          color: 0xE3AC00, hoist: true, manager: true },

  { key: 'sep_staff',  name: '━━━━  트레이너  ━━━━', separator: true },
  { key: 'head_pt',    name: '🔱 헤드 트레이너',   color: 0xFFCF40, hoist: true, staff: true, trainer: true },
  { key: 'pt',         name: '💪 트레이너',        color: 0xFFD98A, hoist: true, staff: true, trainer: true },
  { key: 'rookie_pt',  name: '🌱 수습 트레이너',   color: 0xFFE9B0, hoist: true, staff: true, trainer: true },
  { key: 'desk',       name: '🧾 리셉션',          color: 0xFFF0C2, hoist: true, staff: true },

  { key: 'sep_member', name: '━━━━  회원권  ━━━━', separator: true },
  { key: 'black',      name: '🖤 BLACK 멤버십',    color: 0xE5C100, hoist: true, tier: 3 },
  { key: 'gold',       name: '💛 GOLD 멤버십',     color: 0xFFD24C, hoist: true, tier: 2 },
  { key: 'silver',     name: '🤍 SILVER 멤버십',   color: 0xFFE28A, hoist: true, tier: 1 },
  { key: 'member',     name: '🎫 일반 회원',       color: 0xFFF4CC, hoist: true, tier: 0 },
  { key: 'verified',   name: '✅ 입장 인증',       color: null },

  { key: 'sep_notify', name: '━━━━  알림 설정  ━━━━', separator: true },
  { key: 'n_notice',   name: '📢 공지 알림',   color: null, self: true, emoji: '📢', desc: '중요 공지가 올라올 때 멘션' },
  { key: 'n_pt',       name: '🏋️ PT 알림',    color: null, self: true, emoji: '🏋️', desc: 'PT 예약 오픈 · 트레이너 소식' },
  { key: 'n_event',    name: '🎉 이벤트 알림', color: null, self: true, emoji: '🎉', desc: '대회 · 이벤트 · 프로모션' },
  { key: 'n_rank',     name: '🏆 랭킹 알림',   color: null, self: true, emoji: '🏆', desc: '주간 랭킹 발표 알림' },

  { key: 'sep_style',  name: '━━━━  운동 스타일  ━━━━', separator: true },
  { key: 's_weight',   name: '🏋️ 웨이트',    color: null, self: true, emoji: '🏋️', desc: '중량 · 근비대 위주' },
  { key: 's_cardio',   name: '🏃 유산소',    color: null, self: true, emoji: '🏃', desc: '러닝 · 사이클 · 체지방' },
  { key: 's_cross',    name: '🤸 크로스핏',  color: null, self: true, emoji: '🤸', desc: '고강도 서킷' },
  { key: 's_yoga',     name: '🧘 요가/필라테스', color: null, self: true, emoji: '🧘', desc: '유연성 · 코어' },
  { key: 's_box',      name: '🥊 복싱/격투', color: null, self: true, emoji: '🥊', desc: '스파링 · 미트' },

  { key: 'sep_sys',    name: '━━━━  시스템  ━━━━', separator: true },
  { key: 'muted',      name: '🔇 채팅 정지',  color: 0x5A5A5A },
  { key: 'banned',     name: '⛔ 이용 제한',  color: 0x4A4A4A },
];

// 회원권 등급 정보 (지급 시 사용)
const TIERS = {
  black:  { label: 'BLACK',  emoji: '🖤', price: '₩ 900,000 / 30일', ptFree: 12, perks: ['PT 12회 무료', '24시간 전 구역 개방', '전용 라운지 · 사우나', '프로틴 무제한', '대회 참가비 면제'] },
  gold:   { label: 'GOLD',   emoji: '💛', price: '₩ 450,000 / 30일', ptFree: 6,  perks: ['PT 6회 무료', '그룹 수업 전체 이용', '락커 · 운동복 제공', '프로틴 50% 할인'] },
  silver: { label: 'SILVER', emoji: '🤍', price: '₩ 220,000 / 30일', ptFree: 2,  perks: ['PT 2회 무료', '그룹 수업 주 3회', '락커 제공'] },
  member: { label: '일반',   emoji: '🎫', price: '₩ 90,000 / 30일',  ptFree: 0,  perks: ['기구 · 유산소 존 이용', '샤워실 이용'] },
};

// ────────────────────────────────────────────────────────────────────────────
//  3. 채널 구조
//     access(공개범위): 'guest'  = 인증 전에도 보임
//                       'member' = 인증 완료한 사람만
//                       'staff'  = 임직원 전용
//                       'manage' = 매니저 이상 전용
//     readonly : true 면 일반 사용자는 읽기만 (봇/관리자만 글 작성)
//     panel    : 세팅 시 자동으로 붙는 패널 종류
// ────────────────────────────────────────────────────────────────────────────
const STRUCTURE = [
  {
    category: '⚜️ 「 안내 데스크 」',
    access: 'guest',
    channels: [
      { key: 'rules',    name: '📜│이용-수칙',      access: 'guest',  readonly: true, panel: 'rules',   topic: '헬스장 이용 수칙 · 반드시 정독' },
      { key: 'verify',   name: '✅│입장-인증',      access: 'guest',  readonly: true, panel: 'verify',  topic: '버튼을 눌러 회원 등록을 완료하세요' },
      { key: 'notice',   name: '📢│공지사항',       access: 'member', readonly: true, topic: '운영 공지 · 휴관 안내' },
      { key: 'price',    name: '💳│요금-안내',      access: 'member', readonly: true, panel: 'price',   topic: '회원권 등급 및 이용 요금' },
      { key: 'schedule', name: '🗓️│수업-시간표',    access: 'member', readonly: true, topic: '그룹 수업 · 트레이너 근무 스케줄' },
      { key: 'roles',    name: '🎭│역할-선택',      access: 'member', readonly: true, panel: 'roles',   topic: '알림 · 운동 스타일 역할을 직접 선택' },
    ],
  },
  {
    category: '💛 「 회원 서비스 」',
    access: 'member',
    channels: [
      { key: 'ticket',   name: '🎫│1대1-문의',      access: 'member', readonly: true, panel: 'ticket',   topic: '상담 · 회원권 · 신고 문의' },
      { key: 'ptbook',   name: '🗓️│pt-예약',        access: 'member', readonly: true, panel: 'pt',       topic: 'PT 예약 신청 및 트레이너 승인' },
      { key: 'attend',   name: '📈│출석-체크',      access: 'member', readonly: true, panel: 'attend',   topic: '하루 한 번 출석 체크로 포인트 적립' },
      { key: 'ranking',  name: '🏆│명예의-전당',    access: 'member', readonly: true, topic: '주간 출석 · 포인트 랭킹' },
      { key: 'review',   name: '⭐│후기-게시판',    access: 'member', topic: '트레이너 · 시설 이용 후기' },
    ],
  },
  {
    category: '🏋️ 「 커뮤니티 」',
    access: 'member',
    channels: [
      { key: 'lounge',   name: '💬│자유-라운지',    access: 'member', topic: '회원 자유 대화' },
      { key: 'proof',    name: '📸│운동-인증',      access: 'member', topic: '운동 인증샷 업로드 시 포인트 자동 적립' },
      { key: 'diet',     name: '🍱│식단-공유',      access: 'member', topic: '식단 · 보충제 정보' },
      { key: 'qna',      name: '❓│질문-답변',      access: 'member', topic: '자세 · 루틴 질문은 여기로' },
      { key: 'market',   name: '🛒│중고-장터',      access: 'member', topic: '운동 용품 거래 (거래 사고는 본인 책임)' },
    ],
  },
  {
    category: '💼 「 임직원 전용 」',
    access: 'staff',
    channels: [
      { key: 's_notice', name: '📋│직원-공지',      access: 'staff', readonly: true, topic: '경영진 → 전 직원 공지' },
      { key: 's_work',   name: '🗂️│근무-일지',      access: 'staff', readonly: true, topic: '/근무 출근 · 퇴근 기록 자동 적재' },
      { key: 's_pay',    name: '💰│급여-정산',      access: 'staff', readonly: true, topic: '주간 급여 정산 리포트' },
      { key: 's_sales',  name: '📊│매출-보고',      access: 'staff', topic: '일일 매출 · 회원권 판매 보고' },
      { key: 's_deal',   name: '🤝│제휴-계약',      access: 'manage', topic: '타 기업 제휴 · 계약서 보관' },
      { key: 's_idea',   name: '🗳️│건의함',         access: 'staff', topic: '직원 건의 · 개선 제안' },
      { key: 's_lounge', name: '☕│직원-휴게실',    access: 'staff', topic: '직원 잡담' },
    ],
  },
  {
    category: '🛡️ 「 관리 」',
    access: 'manage',
    channels: [
      { key: 'a_chat',   name: '🔒│관리자-채팅',    access: 'manage', topic: '운영진 전용' },
      { key: 'a_log',    name: '📜│서버-로그',      access: 'manage', readonly: true, topic: '입장 · 퇴장 · 역할 변경 로그' },
      { key: 'a_ticket', name: '🗃️│티켓-기록',      access: 'manage', readonly: true, topic: '종료된 티켓 대화 기록 보관' },
      { key: 'a_punish', name: '⚠️│제재-기록',      access: 'manage', readonly: true, topic: '경고 · 정지 이력' },
      { key: 'a_backup', name: '🗄️│봇-데이터',        access: 'manage', readonly: true, topic: '포인트 · 회원권 · 근무기록 자동 백업 — 이 채널의 파일을 지우지 마세요' },
    ],
  },
  {
    category: '🔊 「 헬스장 음성 」',
    access: 'member',
    voice: true,
    channels: [
      { key: 'v_lobby',  name: '🏛️ 로비',           access: 'member' },
      { key: 'v_weight', name: '🏋️ 웨이트 존',      access: 'member' },
      { key: 'v_cardio', name: '🏃 유산소 존',      access: 'member' },
      { key: 'v_yoga',   name: '🧘 스트레칭 룸',    access: 'member' },
      { key: 'v_pt1',    name: '🤝 상담실 1',       access: 'member', limit: 2 },
      { key: 'v_pt2',    name: '🤝 상담실 2',       access: 'member', limit: 2 },
      { key: 'v_staff',  name: '📋 직원 회의실',    access: 'staff' },
    ],
  },
  {
    category: '🎫 「 진행중인 문의 」',
    access: 'manage',
    ticketParent: true,
    channels: [],
  },
];

// ────────────────────────────────────────────────────────────────────────────
//  4. 티켓(1대1 문의) 종류
// ────────────────────────────────────────────────────────────────────────────
const TICKET_TYPES = [
  { key: 'pt',      label: 'PT 상담 신청',    emoji: '💪', desc: '트레이너 배정 · 프로그램 상담', roles: ['head_pt', 'pt', 'manager', 'gm'] },
  { key: 'pass',    label: '회원권 문의',     emoji: '💳', desc: '등록 · 연장 · 환불 · 홀딩',      roles: ['desk', 'manager', 'gm'] },
  { key: 'facil',   label: '시설 이용 문의',  emoji: '🏋️', desc: '락커 · 사우나 · 기구 고장 신고',  roles: ['desk', 'manager', 'gm'] },
  { key: 'hire',    label: '직원 지원',       emoji: '📄', desc: '트레이너 · 리셉션 채용 지원',     roles: ['gm', 'vice', 'ceo'] },
  { key: 'biz',     label: '기업 제휴',       emoji: '🤝', desc: '타 기업 · 단체 계약 문의',        roles: ['vice', 'ceo'] },
  { key: 'report',  label: '신고 · 건의',     emoji: '🚨', desc: '이용자 신고 · 불편사항',          roles: ['manager', 'gm', 'vice', 'ceo'] },
];

// ────────────────────────────────────────────────────────────────────────────
//  5. 운영 수치
// ────────────────────────────────────────────────────────────────────────────
const ECONOMY = {
  attendPoint: 10,          // 출석 1회 포인트
  streakBonus: 5,           // 연속 출석 하루당 추가 포인트 (최대 7일치)
  proofPoint: 15,           // 운동 인증샷 포인트 (하루 1회)
  reviewPoint: 20,          // 후기 작성 포인트 (하루 1회)
  ptSessionPoint: 30,       // PT 1회 완료 포인트

  // 직급별 시급 (게임 내 화폐)
  wage: {
    ceo: 0, vice: 12000, gm: 10000, manager: 8500,
    head_pt: 8000, pt: 6500, rookie_pt: 4500, desk: 5000,
  },
  currency: '$',

  membershipDays: 30,       // 회원권 기본 기간
};

// ────────────────────────────────────────────────────────────────────────────
//  6. 이용 수칙 (입장 인증 시 동의하는 내용)
// ────────────────────────────────────────────────────────────────────────────
const RULES = [
  { title: '01 · 캐릭터 유지', body: '디스코드 내 모든 대화는 **OOC(현실)** 기준입니다. 인게임 상황은 인게임에서 풀어주세요.' },
  { title: '02 · 상호 존중',   body: '욕설, 비하, 성희롱, 정치·종교 논쟁은 **즉시 제재**됩니다.' },
  { title: '03 · 예약 문화',   body: 'PT 예약 후 무단 불참 3회 시 **예약 권한이 30일 정지**됩니다.' },
  { title: '04 · 광고 금지',   body: '타 서버 · 타 기업 홍보는 제휴 승인 후에만 가능합니다.' },
  { title: '05 · 개인정보',    body: '실제 개인정보(연락처·주소·계좌)를 공개 채널에 올리지 마세요.' },
  { title: '06 · 분쟁 처리',   body: '모든 분쟁은 캡처와 함께 `🎫│1대1-문의`로 접수해 주세요. 공개 채널 저격은 금지입니다.' },
];

// ────────────────────────────────────────────────────────────────────────────
//  7. 커스텀 이모지 (assets/emoji 폴더의 PNG를 서버에 자동 업로드)
// ────────────────────────────────────────────────────────────────────────────
const CUSTOM_EMOJIS = [
  { name: 'olympus',    file: 'olympus.png' },
  { name: 'tier_black', file: 'tier_black.png' },
  { name: 'tier_gold',  file: 'tier_gold.png' },
  { name: 'tier_silver',file: 'tier_silver.png' },
  { name: 'dumbbell',   file: 'dumbbell.png' },
  { name: 'gold_check', file: 'gold_check.png' },
  { name: 'gold_ticket',file: 'gold_ticket.png' },
  { name: 'gold_crown', file: 'gold_crown.png' },
];

module.exports = {
  BRAND, DIVIDER, ROLES, TIERS, STRUCTURE,
  TICKET_TYPES, ECONOMY, RULES, CUSTOM_EMOJIS,
};
