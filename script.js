// ===== ① 준비 (canvas, ctx) =====

const WIDTH = 960;
const HEIGHT = 600;
const BASE_MAX_TEMPERATURE = 273;
const PLAYER_TEMPERATURE_RATE = 36;
const ENEMY_SPAWN_INTERVAL = 2.8;
const MIN_ENEMY_SPAWN_INTERVAL = 0.58;
const MAX_ENEMIES = 240;
const ENEMY_HP_INTERVAL = 20;
const FIELD_ATTACK_INTERVAL = 0.9;
const DEFAULT_FIELD_RADIUS = 128;
const DEFAULT_PICKUP_RADIUS = 160;
const MISSILE_SPEED = 540;
const COLD_PATCH_DURATION = 1.6;

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");
const temperatureLabel = document.querySelector("#temperature");
const temperatureTrack = document.querySelector(".temperature-track");
const temperatureFill = document.querySelector("#temperature-fill");
const temperatureLimitLabel = document.querySelector("#temperature-limit");
const enemyCountLabel = document.querySelector("#enemy-count");
const threatLevelLabel = document.querySelector("#threat-level");
const skillStatusLabel = document.querySelector("#skill-status");
const levelLabel = document.querySelector("#level-label");
const experienceLabel = document.querySelector("#experience-label");
const experienceTrack = document.querySelector(".experience-track");
const experienceFill = document.querySelector("#experience-fill");
const levelUpOverlay = document.querySelector("#level-up");
const upgradeChoices = document.querySelector("#upgrade-choices");
const gameOverOverlay = document.querySelector("#game-over");
const restartButton = document.querySelector("#restart");


// ===== ② 상태 변수 =====

const player = {
	x: WIDTH / 2,
	y: HEIGHT / 2,
	radius: 13,
	speed: 250,
	temperature: 0,
	maxTemperature: BASE_MAX_TEMPERATURE,
	fieldEnabled: false,
	fieldRadius: 0,
	fieldDamage: 1,
	pickupRadius: DEFAULT_PICKUP_RADIUS,
	passiveCooling: 0,
	missileDamage: 1,
	missileInterval: 0.48,
	glacialSpikeEnabled: false,
	spikeDamage: 7,
	spikeInterval: 3.8,
	entropyReleaseEnabled: false,
	entropyReleaseDamage: 12,
	entropyReleaseCooldown: 28,
	thermalConductivity: 0,
};

const keys = new Set();
const enemies = [];
const entropyGems = [];
const missiles = [];
const glacialSpikes = [];
const coldPatches = [];
const iceBursts = [];
const shockwaves = [];
const backgroundDots = Array.from({ length: 95 }, () => ({
	x: Math.random() * WIDTH,
	y: Math.random() * HEIGHT,
	radius: Math.random() * 1.3 + 0.3,
	alpha: Math.random() * 0.35 + 0.12,
}));

let spawnTimer = 0;
let previousTime = 0;
let gameOver = false;
let paused = false;
let showDebug = true;
let showHitbox = showDebug;
let fieldTimer = 0;
let missileTimer = 0;
let spikeTimer = 0;
let entropyReleaseCooldownRemaining = 0;
let gameTimeSeconds = 0;
let level = 1;
let experience = 0;
let score = 0;
let displayedTemperature = -1;
let mouseHeld = false;
let aimTarget = { x: WIDTH / 2 + 1, y: HEIGHT / 2 };

const upgrades = [
	{
		id: "endothermic-field",
		title: "흡열 역장",
		description: "주변 적을 주기적으로 얼리고 둔화시키는 범위 공격을 해금합니다.",
		icon: "❄",
		apply: () => {
			player.fieldEnabled = true;
			player.fieldRadius = DEFAULT_FIELD_RADIUS;
		},
	},
	{
		id: "field-damage",
		title: "흡열 강화",
		description: "흡열 역장의 공격력이 1 증가합니다.",
		icon: "✦",
		apply: () => { player.fieldDamage += 1; },
	},
	{
		id: "field-radius",
		title: "냉각 범위 확장",
		description: "흡열 역장의 범위가 24px 넓어집니다.",
		icon: "◎",
		apply: () => { player.fieldRadius += 24; },
	},
	{
		id: "glacial-spike",
		title: "빙하 쐐기",
		description: "가장 체력이 높은 적을 관통하는 얼음 창을 발사해 궤적의 적을 결빙시킵니다.",
		icon: "❅",
		apply: () => { player.glacialSpikeEnabled = true; },
	},
	{
		id: "spike-damage",
		title: "빙하 쐐기 강화",
		description: "빙하 쐐기의 관통 피해가 3 증가합니다.",
		icon: "✦",
		apply: () => { player.spikeDamage += 3; },
	},
	{
		id: "spike-frequency",
		title: "빙하 쐐기 급속 발사",
		description: "빙하 쐐기 발사 간격이 0.5초 줄어듭니다.",
		icon: "»",
		apply: () => {
			player.spikeInterval = Math.max(1.3, player.spikeInterval - 0.5);
		},
	},
	{
		id: "entropy-release",
		title: "엔트로피 방출",
		description: "온도 200K 이상에서 E를 눌러 적을 밀쳐내고 온도를 크게 낮춥니다. 재사용 대기시간 28초.",
		icon: "◉",
		apply: () => { player.entropyReleaseEnabled = true; },
	},
	{
		id: "entropy-release-power",
		title: "엔트로피 방출 강화",
		description: "방출 피해가 5 증가하고 재사용 대기시간이 4초 감소합니다.",
		icon: "✧",
		apply: () => {
			player.entropyReleaseDamage += 5;
			player.entropyReleaseCooldown = Math.max(12, player.entropyReleaseCooldown - 4);
		},
	},
	{
		id: "heat-sink",
		title: "고성능 방열판",
		description: "이동이나 공격을 쉬는 동안 초당 온도를 1K 낮춥니다. 중첩 가능.",
		icon: "❄",
		apply: () => { player.passiveCooling += 1; },
	},
	{
		id: "entropy-magnet",
		title: "초전도체 코일",
		description: "엔트로피 조각을 끌어당기는 범위가 35px 넓어집니다. 중첩 가능.",
		icon: "⌖",
		apply: () => { player.pickupRadius += 35; },
	},
	{
		id: "specific-heat",
		title: "비열 증가",
		description: "게임 오버 임계 온도가 17K 상승합니다.",
		icon: "◇",
		apply: () => {
			player.maxTemperature += 17;
			updateTemperatureDisplay();
		},
	},
	{
		id: "thermal-conductivity",
		title: "열전도율 증폭",
		description: "냉기 피해가 주변 적에게 연쇄 전파됩니다. 중첩 시 연쇄 범위와 피해가 증가합니다.",
		icon: "⌁",
		apply: () => { player.thermalConductivity += 1; },
	},
	{
		id: "missile-damage",
		title: "질소 탄두 강화",
		description: "액체질소 미사일의 공격력이 1 증가합니다.",
		icon: "✧",
		apply: () => { player.missileDamage += 1; },
	},
	{
		id: "missile-fire-rate",
		title: "급속 냉각 장전",
		description: "미사일 발사 간격이 0.08초 줄어듭니다.",
		icon: "»",
		apply: () => {
			player.missileInterval = Math.max(0.16, player.missileInterval - 0.08);
		},
	},
];


// ===== ③ 이벤트 =====

window.addEventListener("keydown", (event) => {
	if (event.code === "KeyD" && !event.repeat) {
		showDebug = !showDebug;
		showHitbox = showDebug;
	}

	if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(event.code)) {
		event.preventDefault();
		keys.add(event.code);
	} else if (event.code === "KeyE") {
		event.preventDefault();
		if (!event.repeat) {
			activateEntropyRelease();
		}
	}
});

window.addEventListener("keyup", (event) => {
	keys.delete(event.code);
});

canvas.addEventListener("pointermove", updateAimTarget);
canvas.addEventListener("pointerdown", (event) => {
	if (event.button !== 0 || gameOver || paused) {
		return;
	}

	updateAimTarget(event);
	mouseHeld = true;
	missileTimer = 0;
	fireMissile();
});

window.addEventListener("pointerup", (event) => {
	if (event.button === 0) {
		mouseHeld = false;
	}
});

window.addEventListener("pointercancel", () => {
	mouseHeld = false;
});

window.addEventListener("blur", () => {
	keys.clear();
	mouseHeld = false;
});

restartButton.addEventListener("click", resetGame);


// ===== ④ 함수들 =====

function experienceToNextLevel() {
	return 4 + (level - 1) * 3;
}

function updateExperienceDisplay() {
	const requiredExperience = experienceToNextLevel();
	levelLabel.textContent = `LV. ${level}`;
	experienceLabel.textContent = `${experience} / ${requiredExperience} ENTROPY`;
	experienceTrack.setAttribute("aria-valuemax", String(requiredExperience));
	experienceTrack.setAttribute("aria-valuenow", String(experience));
	experienceFill.style.width = `${(experience / requiredExperience) * 100}%`;
}

function openLevelUp() {
	paused = true;
	mouseHeld = false;
	levelUpOverlay.hidden = false;
	upgradeChoices.replaceChildren();

	const fieldUpgrade = upgrades.find((upgrade) => upgrade.id === "endothermic-field");
	const availableUpgrades = upgrades.filter((upgrade) => {
		if (upgrade.id === "endothermic-field") {
			return false;
		}
		if (upgrade.id === "glacial-spike" && player.glacialSpikeEnabled) {
			return false;
		}
		if (upgrade.id === "entropy-release" && player.entropyReleaseEnabled) {
			return false;
		}
		if (upgrade.id.startsWith("field-")) {
			return player.fieldEnabled;
		}
		if (upgrade.id.startsWith("spike-")) {
			return player.glacialSpikeEnabled;
		}
		if (upgrade.id.startsWith("entropy-release-")) {
			return player.entropyReleaseEnabled;
		}
		return true;
	});

	for (let index = availableUpgrades.length - 1; index > 0; index -= 1) {
		const swapIndex = Math.floor(Math.random() * (index + 1));
		[availableUpgrades[index], availableUpgrades[swapIndex]] =
			[availableUpgrades[swapIndex], availableUpgrades[index]];
	}

	const choices = player.fieldEnabled
		? availableUpgrades.slice(0, 3)
		: [fieldUpgrade, ...availableUpgrades.slice(0, 2)];

	choices.forEach((upgrade) => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "upgrade-card";

		const icon = document.createElement("span");
		icon.className = "upgrade-icon";
		icon.setAttribute("aria-hidden", "true");
		icon.textContent = upgrade.icon;

		const title = document.createElement("strong");
		title.textContent = upgrade.title;

		const description = document.createElement("small");
		description.textContent = upgrade.description;

		button.append(icon, title, description);
		button.addEventListener("click", () => {
			upgrade.apply();
			experience -= experienceToNextLevel();
			level += 1;
			paused = false;
			levelUpOverlay.hidden = true;
			updateExperienceDisplay();
			updateTemperatureDisplay();
			updateSkillStatus();
			canvas.focus();
			if (experience >= experienceToNextLevel()) {
				openLevelUp();
			}
		});

		upgradeChoices.append(button);
	});

	upgradeChoices.querySelector("button")?.focus();
}

function spawnEnemy() {
	if (enemies.length >= MAX_ENEMIES) {
		return;
	}

	const edge = Math.floor(Math.random() * 4);
	const margin = 24;
	let x;
	let y;

	if (edge === 0) {
		x = Math.random() * WIDTH;
		y = -margin;
	} else if (edge === 1) {
		x = WIDTH + margin;
		y = Math.random() * HEIGHT;
	} else if (edge === 2) {
		x = Math.random() * WIDTH;
		y = HEIGHT + margin;
	} else {
		x = -margin;
		y = Math.random() * HEIGHT;
	}

	const difficultyTier = Math.floor(gameTimeSeconds / ENEMY_HP_INTERVAL);
	const maxHp = 3 + difficultyTier;
	enemies.push({
		x,
		y,
		size: 17,
		speed: 48 + Math.random() * 22 + difficultyTier * 2,
		hp: maxHp,
		maxHp,
		slowTimer: 0,
		stunTimer: 0,
		knockbackVx: 0,
		knockbackVy: 0,
	});
}

function resetGame() {
	player.x = WIDTH / 2;
	player.y = HEIGHT / 2;
	player.temperature = 0;
	player.maxTemperature = BASE_MAX_TEMPERATURE;
	player.fieldEnabled = false;
	player.fieldRadius = 0;
	player.fieldDamage = 1;
	player.pickupRadius = DEFAULT_PICKUP_RADIUS;
	player.passiveCooling = 0;
	player.missileDamage = 1;
	player.missileInterval = 0.48;
	player.glacialSpikeEnabled = false;
	player.spikeDamage = 7;
	player.spikeInterval = 3.8;
	player.entropyReleaseEnabled = false;
	player.entropyReleaseDamage = 12;
	player.entropyReleaseCooldown = 28;
	player.thermalConductivity = 0;
	enemies.length = 0;
	entropyGems.length = 0;
	missiles.length = 0;
	glacialSpikes.length = 0;
	coldPatches.length = 0;
	iceBursts.length = 0;
	shockwaves.length = 0;
	spawnTimer = 0;
	fieldTimer = 0;
	missileTimer = 0;
	spikeTimer = 0;
	entropyReleaseCooldownRemaining = 0;
	gameTimeSeconds = 0;
	previousTime = 0;
	gameOver = false;
	paused = false;
	level = 1;
	experience = 0;
	score = 0;
	displayedTemperature = -1;
	keys.clear();
	mouseHeld = false;
	aimTarget = { x: WIDTH / 2 + 1, y: HEIGHT / 2 };
	gameOverOverlay.hidden = true;
	levelUpOverlay.hidden = true;
	updateTemperatureDisplay();
	updateExperienceDisplay();
	updateSkillStatus();
	canvas.focus();
}

function updateTemperatureDisplay() {
	const temperature = Math.min(player.maxTemperature, player.temperature);
	const roundedTemperature = Math.floor(temperature);

	if (roundedTemperature !== displayedTemperature) {
		temperatureLabel.textContent = String(roundedTemperature);
		temperatureTrack.setAttribute("aria-valuenow", String(roundedTemperature));
		displayedTemperature = roundedTemperature;
	}

	temperatureTrack.setAttribute("aria-valuemax", String(player.maxTemperature));
	temperatureLimitLabel.textContent = `${player.maxTemperature} K`;
	temperatureFill.style.width = `${(temperature / player.maxTemperature) * 100}%`;
}

function updateSkillStatus() {
	const statuses = [];
	if (player.fieldEnabled) statuses.push("FIELD ACTIVE");
	if (player.glacialSpikeEnabled) statuses.push("SPIKE ACTIVE");
	if (player.entropyReleaseEnabled) {
		const releaseStatus = entropyReleaseCooldownRemaining > 0
			? `E ${Math.ceil(entropyReleaseCooldownRemaining)}s`
			: player.temperature >= 200
				? "E READY"
				: `E ${Math.ceil(200 - player.temperature)}K`;
		statuses.push(releaseStatus);
	}
	skillStatusLabel.textContent = statuses.length > 0 ? statuses.join(" · ") : "SKILLS LOCKED";
}

function updateAimTarget(event) {
	const bounds = canvas.getBoundingClientRect();
	aimTarget.x = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
	aimTarget.y = ((event.clientY - bounds.top) / bounds.height) * HEIGHT;
}

function fireMissile() {
	if (gameOver || paused) {
		return;
	}

	const dx = aimTarget.x - player.x;
	const dy = aimTarget.y - player.y;
	const distance = Math.hypot(dx, dy);
	if (distance < 1) {
		return;
	}

	missiles.push({
		x: player.x,
		y: player.y,
		vx: (dx / distance) * MISSILE_SPEED,
		vy: (dy / distance) * MISSILE_SPEED,
		damage: player.missileDamage,
		radius: 5,
		lifetime: 1.8,
	});
}

function createColdPatch(x, y) {
	coldPatches.push({
		x,
		y,
		radius: 52,
		remaining: COLD_PATCH_DURATION,
	});
}

function createIceBurst(x, y, scale = 1) {
	iceBursts.push({ x, y, age: 0, duration: 0.42, scale });
}

function applyColdHit(enemy, damage, stunDuration = 0, allowChain = true) {
	if (enemy.hp <= 0) {
		return;
	}

	enemy.hp -= damage;
	enemy.slowTimer = Math.max(enemy.slowTimer, 0.65);
	enemy.stunTimer = Math.max(enemy.stunTimer, stunDuration);

	if (!allowChain || player.thermalConductivity === 0) {
		return;
	}

	const chainRadius = 64 + player.thermalConductivity * 12;
	const chainDamage = damage * Math.min(0.65, 0.22 * player.thermalConductivity);
	for (const nearbyEnemy of enemies) {
		if (
			nearbyEnemy !== enemy &&
			nearbyEnemy.hp > 0 &&
			Math.hypot(nearbyEnemy.x - enemy.x, nearbyEnemy.y - enemy.y) <= chainRadius
		) {
			nearbyEnemy.hp -= chainDamage;
			nearbyEnemy.slowTimer = Math.max(nearbyEnemy.slowTimer, 0.65);
			nearbyEnemy.stunTimer = Math.max(nearbyEnemy.stunTimer, 0.3);
		}
	}
}

function fireGlacialSpike() {
	const target = enemies.reduce((strongest, enemy) => {
		if (enemy.hp <= 0) {
			return strongest;
		}
		if (!strongest || enemy.hp > strongest.hp) {
			return enemy;
		}
		if (enemy.hp === strongest.hp) {
			return Math.hypot(enemy.x - player.x, enemy.y - player.y) <
				Math.hypot(strongest.x - player.x, strongest.y - player.y)
				? enemy
				: strongest;
		}
		return strongest;
	}, null);

	if (!target) {
		return;
	}

	const dx = target.x - player.x;
	const dy = target.y - player.y;
	const distance = Math.hypot(dx, dy) || 1;
	glacialSpikes.push({
		x: player.x,
		y: player.y,
		vx: (dx / distance) * 920,
		vy: (dy / distance) * 920,
		damage: player.spikeDamage,
		radius: 9,
		lifetime: 1.3,
		hitEnemies: new Set(),
	});
}

function activateEntropyRelease() {
	if (
		!player.entropyReleaseEnabled ||
		gameOver ||
		paused ||
		player.temperature < 200 ||
		entropyReleaseCooldownRemaining > 0
	) {
		return;
	}

	player.temperature = Math.max(0, player.temperature - 135);
	entropyReleaseCooldownRemaining = player.entropyReleaseCooldown;
	shockwaves.push({ x: player.x, y: player.y, age: 0, duration: 0.9 });

	for (const enemy of enemies) {
		if (enemy.hp <= 0) {
			continue;
		}
		applyColdHit(enemy, player.entropyReleaseDamage, 0.45, false);
		const dx = enemy.x - player.x;
		const dy = enemy.y - player.y;
		const distance = Math.hypot(dx, dy) || 1;
		enemy.knockbackVx += (dx / distance) * 620;
		enemy.knockbackVy += (dy / distance) * 620;
	}
	updateTemperatureDisplay();
	updateSkillStatus();
}

function distanceToSegment(pointX, pointY, startX, startY, endX, endY) {
	const segmentX = endX - startX;
	const segmentY = endY - startY;
	const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
	const projection = segmentLengthSquared === 0
		? 0
		: Math.max(0, Math.min(
			1,
			((pointX - startX) * segmentX + (pointY - startY) * segmentY) /
				segmentLengthSquared,
		));
	const nearestX = startX + projection * segmentX;
	const nearestY = startY + projection * segmentY;
	return Math.hypot(pointX - nearestX, pointY - nearestY);
}

function update(deltaTime) {
	let directionX = 0;
	let directionY = 0;

	if (keys.has("KeyA")) directionX -= 1;
	if (keys.has("KeyD")) directionX += 1;
	if (keys.has("KeyW")) directionY -= 1;
	if (keys.has("KeyS")) directionY += 1;

	if (directionX !== 0 || directionY !== 0) {
		const magnitude = Math.hypot(directionX, directionY);
		player.x += (directionX / magnitude) * player.speed * deltaTime;
		player.y += (directionY / magnitude) * player.speed * deltaTime;
	}

	player.x = Math.max(player.radius, Math.min(WIDTH - player.radius, player.x));
	player.y = Math.max(player.radius, Math.min(HEIGHT - player.radius, player.y));

	gameTimeSeconds += deltaTime;
	const spawnInterval = Math.max(
		MIN_ENEMY_SPAWN_INTERVAL,
		ENEMY_SPAWN_INTERVAL - gameTimeSeconds * 0.015,
	);
	const enemiesPerWave = Math.min(1 + Math.floor(gameTimeSeconds / 20), 6);
	spawnTimer += deltaTime;
	while (spawnTimer >= spawnInterval) {
		spawnTimer -= spawnInterval;
		for (let count = 0; count < enemiesPerWave; count += 1) {
			spawnEnemy();
		}
	}

	player.temperature = Math.max(
		0,
		player.temperature - player.passiveCooling *
			(directionX === 0 && directionY === 0 || !mouseHeld ? 1 : 0) * deltaTime,
	);
	entropyReleaseCooldownRemaining = Math.max(0, entropyReleaseCooldownRemaining - deltaTime);
	if (mouseHeld) {
		missileTimer += deltaTime;
		while (missileTimer >= player.missileInterval) {
			missileTimer -= player.missileInterval;
			fireMissile();
		}
	} else {
		missileTimer = 0;
	}
	if (player.glacialSpikeEnabled) {
		spikeTimer += deltaTime;
		while (spikeTimer >= player.spikeInterval) {
			spikeTimer -= player.spikeInterval;
			fireGlacialSpike();
		}
	} else {
		spikeTimer = 0;
	}

	for (let index = coldPatches.length - 1; index >= 0; index -= 1) {
		coldPatches[index].remaining -= deltaTime;
		if (coldPatches[index].remaining <= 0) {
			coldPatches.splice(index, 1);
		}
	}
	for (let index = iceBursts.length - 1; index >= 0; index -= 1) {
		iceBursts[index].age += deltaTime;
		if (iceBursts[index].age >= iceBursts[index].duration) {
			iceBursts.splice(index, 1);
		}
	}
	for (let index = shockwaves.length - 1; index >= 0; index -= 1) {
		shockwaves[index].age += deltaTime;
		if (shockwaves[index].age >= shockwaves[index].duration) {
			shockwaves.splice(index, 1);
		}
	}

	if (player.fieldEnabled) {
		fieldTimer += deltaTime;
	}
	const fieldAttackReady = player.fieldEnabled && fieldTimer >= FIELD_ATTACK_INTERVAL;
	if (fieldAttackReady) {
		fieldTimer -= FIELD_ATTACK_INTERVAL;
	}

	for (let index = enemies.length - 1; index >= 0; index -= 1) {
		const enemy = enemies[index];
		enemy.slowTimer = Math.max(0, enemy.slowTimer - deltaTime);
		enemy.stunTimer = Math.max(0, enemy.stunTimer - deltaTime);
		const insideColdPatch = coldPatches.some((patch) => (
			Math.hypot(enemy.x - patch.x, enemy.y - patch.y) <= patch.radius
		));
		const dx = player.x - enemy.x;
		const dy = player.y - enemy.y;
		const distance = Math.hypot(dx, dy) || 1;
		const movementScale = enemy.stunTimer > 0
			? 0
			: enemy.slowTimer > 0 || insideColdPatch ? 0.48 : 1;
		enemy.x += (dx / distance) * enemy.speed * movementScale * deltaTime;
		enemy.y += (dy / distance) * enemy.speed * movementScale * deltaTime;
		enemy.x += enemy.knockbackVx * deltaTime;
		enemy.y += enemy.knockbackVy * deltaTime;
		const knockbackDamping = Math.exp(-5 * deltaTime);
		enemy.knockbackVx *= knockbackDamping;
		enemy.knockbackVy *= knockbackDamping;

		if (fieldAttackReady && Math.hypot(player.x - enemy.x, player.y - enemy.y) <= player.fieldRadius) {
			applyColdHit(enemy, player.fieldDamage, 0.2);
			enemy.slowTimer = 1.1;
		}
	}

	for (let index = missiles.length - 1; index >= 0; index -= 1) {
		const missile = missiles[index];
		const previousX = missile.x;
		const previousY = missile.y;
		missile.x += missile.vx * deltaTime;
		missile.y += missile.vy * deltaTime;
		missile.lifetime -= deltaTime;

		let hitEnemy = null;
		for (const enemy of enemies) {
			if (
				enemy.hp > 0 &&
				distanceToSegment(
					enemy.x,
					enemy.y,
					previousX,
					previousY,
					missile.x,
					missile.y,
				) <= missile.radius + enemy.size / 2
			) {
				hitEnemy = enemy;
				break;
			}
		}

		if (hitEnemy) {
			applyColdHit(hitEnemy, missile.damage);
			createColdPatch(missile.x, missile.y);
			createIceBurst(missile.x, missile.y, 0.6);
			missiles.splice(index, 1);
		} else if (
			missile.lifetime <= 0 ||
			missile.x < -20 ||
			missile.x > WIDTH + 20 ||
			missile.y < -20 ||
			missile.y > HEIGHT + 20
		) {
			missiles.splice(index, 1);
		}
	}

	for (let index = glacialSpikes.length - 1; index >= 0; index -= 1) {
		const spike = glacialSpikes[index];
		const previousX = spike.x;
		const previousY = spike.y;
		spike.x += spike.vx * deltaTime;
		spike.y += spike.vy * deltaTime;
		spike.lifetime -= deltaTime;

		for (const enemy of enemies) {
			if (
				enemy.hp > 0 &&
				!spike.hitEnemies.has(enemy) &&
				distanceToSegment(enemy.x, enemy.y, previousX, previousY, spike.x, spike.y) <=
					spike.radius + enemy.size / 2
			) {
				spike.hitEnemies.add(enemy);
				applyColdHit(enemy, spike.damage, 1.5);
				createIceBurst(enemy.x, enemy.y, 1.2);
			}
		}

		if (
			spike.lifetime <= 0 ||
			spike.x < -40 ||
			spike.x > WIDTH + 40 ||
			spike.y < -40 ||
			spike.y > HEIGHT + 40
		) {
			glacialSpikes.splice(index, 1);
		}
	}

	let touchingEnemies = 0;
	for (let index = enemies.length - 1; index >= 0; index -= 1) {
		const enemy = enemies[index];
		if (enemy.hp <= 0) {
			score += 100;
			entropyGems.push({
				x: enemy.x,
				y: enemy.y,
				radius: 7,
				value: 1,
				age: 0,
			});
			enemies.splice(index, 1);
			continue;
		}

		const distanceToPlayer = Math.hypot(player.x - enemy.x, player.y - enemy.y);
		if (distanceToPlayer < player.radius + enemy.size * 0.58) {
			touchingEnemies += 1;
		}
	}

	if (touchingEnemies > 0 && !gameOver) {
		player.temperature += touchingEnemies * PLAYER_TEMPERATURE_RATE * deltaTime;
		if (player.temperature >= player.maxTemperature) {
			player.temperature = player.maxTemperature;
			gameOver = true;
			gameOverOverlay.hidden = false;
			levelUpOverlay.hidden = true;
			paused = false;
			keys.clear();
			mouseHeld = false;
		}
	}

	for (let index = entropyGems.length - 1; index >= 0; index -= 1) {
		const gem = entropyGems[index];
		gem.age += deltaTime;
		const dx = player.x - gem.x;
		const dy = player.y - gem.y;
		const distance = Math.hypot(dx, dy) || 1;

		if (distance <= player.radius + gem.radius) {
			experience += gem.value;
			entropyGems.splice(index, 1);
			continue;
		}

		if (distance <= player.pickupRadius) {
			const magnetSpeed = 360;
			const step = Math.min(magnetSpeed * deltaTime, distance);
			gem.x += (dx / distance) * step;
			gem.y += (dy / distance) * step;
		}
	}

	if (!gameOver && !paused && experience >= experienceToNextLevel()) {
		openLevelUp();
	}

	enemyCountLabel.textContent = `HOSTILES ${String(enemies.length).padStart(2, "0")}`;
	threatLevelLabel.textContent = `THREAT ${String(Math.floor(gameTimeSeconds / ENEMY_HP_INTERVAL) + 1).padStart(2, "0")}`;
	updateTemperatureDisplay();
	updateExperienceDisplay();
	updateSkillStatus();
}

function drawBackground() {
	const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
	gradient.addColorStop(0, "#0b1c2a");
	gradient.addColorStop(1, "#07121e");
	context.fillStyle = gradient;
	context.fillRect(0, 0, WIDTH, HEIGHT);

	backgroundDots.forEach((dot) => {
		context.globalAlpha = dot.alpha;
		context.fillStyle = "#b8eaff";
		context.beginPath();
		context.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
		context.fill();
	});
	context.globalAlpha = 1;

	const vignette = context.createRadialGradient(
		WIDTH / 2, HEIGHT / 2, 80,
		WIDTH / 2, HEIGHT / 2, WIDTH * 0.7,
	);
	vignette.addColorStop(0, "rgba(4, 12, 20, 0)");
	vignette.addColorStop(1, "rgba(2, 8, 14, 0.52)");
	context.fillStyle = vignette;
	context.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawPlayer() {
	const aura = context.createRadialGradient(
		player.x, player.y, 3,
		player.x, player.y, 42,
	);
	aura.addColorStop(0, "rgba(105, 235, 255, 0.42)");
	aura.addColorStop(1, "rgba(47, 174, 224, 0)");
	context.fillStyle = aura;
	context.beginPath();
	context.arc(player.x, player.y, 42, 0, Math.PI * 2);
	context.fill();

	context.save();
	context.shadowColor = "#6ceaff";
	context.shadowBlur = 20;
	context.fillStyle = "#d9fbff";
	context.strokeStyle = "#64dff7";
	context.lineWidth = 3;
	context.beginPath();
	context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
	context.fill();
	context.stroke();
	context.restore();

	context.fillStyle = "#1687b1";
	context.beginPath();
	context.arc(player.x, player.y, 4, 0, Math.PI * 2);
	context.fill();
}

function drawEndothermicField() {
	if (!player.fieldEnabled) {
		return;
	}

	const pulse = 0.96 + Math.sin(fieldTimer * 8) * 0.035;
	context.save();
	context.fillStyle = "rgba(70, 190, 245, 0.035)";
	context.strokeStyle = "rgba(101, 218, 255, 0.36)";
	context.lineWidth = 1.5;
	context.setLineDash([6, 9]);
	context.lineDashOffset = -fieldTimer * 14;
	context.beginPath();
	context.arc(player.x, player.y, player.fieldRadius * pulse, 0, Math.PI * 2);
	context.fill();
	context.stroke();
	context.restore();
}

function drawGlacialSpike(spike) {
	context.save();
	context.translate(spike.x, spike.y);
	context.rotate(Math.atan2(spike.vy, spike.vx));
	context.shadowColor = "#86eaff";
	context.shadowBlur = 22;
	context.fillStyle = "rgba(172, 244, 255, 0.78)";
	context.strokeStyle = "#ecfdff";
	context.lineWidth = 1.5;
	context.beginPath();
	context.moveTo(23, 0);
	context.lineTo(-14, -8);
	context.lineTo(-8, 0);
	context.lineTo(-14, 8);
	context.closePath();
	context.fill();
	context.stroke();
	context.shadowBlur = 0;
	context.strokeStyle = "rgba(69, 173, 220, 0.8)";
	context.beginPath();
	context.moveTo(15, 0);
	context.lineTo(-12, 0);
	context.stroke();
	context.restore();
}

function drawIceBurst(burst) {
	const progress = burst.age / burst.duration;
	const radius = 7 + progress * 24 * burst.scale;
	context.save();
	context.globalAlpha = 1 - progress;
	context.translate(burst.x, burst.y);
	context.strokeStyle = "#c8f6ff";
	context.shadowColor = "#76dcff";
	context.shadowBlur = 12;
	context.lineWidth = 2;
	for (let shard = 0; shard < 7; shard += 1) {
		const angle = shard * (Math.PI * 2 / 7) + progress * 0.4;
		const innerRadius = radius * 0.25;
		const outerRadius = radius * (0.7 + (shard % 3) * 0.15);
		context.beginPath();
		context.moveTo(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius);
		context.lineTo(Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius);
		context.stroke();
	}
	context.restore();
}

function drawColdPatch(patch) {
	const opacity = Math.min(1, patch.remaining / 0.35);
	context.save();
	context.globalAlpha = opacity;
	context.fillStyle = "rgba(77, 198, 255, 0.1)";
	context.strokeStyle = "rgba(118, 222, 255, 0.55)";
	context.lineWidth = 1.5;
	context.beginPath();
	context.arc(patch.x, patch.y, patch.radius, 0, Math.PI * 2);
	context.fill();
	context.stroke();
	context.restore();
}

function drawShockwave(wave) {
	const progress = wave.age / wave.duration;
	const radius = progress * Math.hypot(WIDTH, HEIGHT);
	const opacity = 1 - progress;
	context.save();
	context.globalAlpha = opacity;
	context.lineWidth = 12 * (1 - progress) + 2;
	context.strokeStyle = "#72dcff";
	context.shadowColor = "#ff806c";
	context.shadowBlur = 28;
	context.beginPath();
	context.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
	context.stroke();
	context.lineWidth = 3;
	context.strokeStyle = "#ffe0c5";
	context.beginPath();
	context.arc(wave.x, wave.y, radius * 0.88, 0, Math.PI * 2);
	context.stroke();
	context.restore();
}

function drawMissile(missile) {
	context.save();
	context.translate(missile.x, missile.y);
	context.rotate(Math.atan2(missile.vy, missile.vx));
	context.shadowColor = "#8aeaff";
	context.shadowBlur = 12;
	context.fillStyle = "#d9fbff";
	context.beginPath();
	context.ellipse(0, 0, 9, 3.2, 0, 0, Math.PI * 2);
	context.fill();
	context.shadowBlur = 0;
	context.fillStyle = "rgba(87, 191, 255, 0.82)";
	context.fillRect(-15, -1.2, 7, 2.4);
	context.restore();
}

function drawAimReticle() {
	context.save();
	context.strokeStyle = "rgba(145, 226, 255, 0.75)";
	context.lineWidth = 1.5;
	context.beginPath();
	context.arc(aimTarget.x, aimTarget.y, 8, 0, Math.PI * 2);
	context.moveTo(aimTarget.x - 13, aimTarget.y);
	context.lineTo(aimTarget.x - 5, aimTarget.y);
	context.moveTo(aimTarget.x + 5, aimTarget.y);
	context.lineTo(aimTarget.x + 13, aimTarget.y);
	context.moveTo(aimTarget.x, aimTarget.y - 13);
	context.lineTo(aimTarget.x, aimTarget.y - 5);
	context.moveTo(aimTarget.x, aimTarget.y + 5);
	context.lineTo(aimTarget.x, aimTarget.y + 13);
	context.stroke();
	context.restore();
}

function drawEntropyGem(gem) {
	const bob = Math.sin(gem.age * 5) * 2;
	context.save();
	context.translate(gem.x, gem.y + bob);
	context.rotate(Math.PI / 4);
	context.shadowColor = "#57bfff";
	context.shadowBlur = 14;
	context.fillStyle = "#75d7ff";
	context.fillRect(-gem.radius * 0.7, -gem.radius * 0.7, gem.radius * 1.4, gem.radius * 1.4);
	context.shadowBlur = 0;
	context.fillStyle = "#e0f8ff";
	context.fillRect(-2, -2, 4, 4);
	context.restore();
}

function drawEnemy(enemy) {
	const halfSize = enemy.size / 2;
	context.save();
	const frozen = enemy.stunTimer > 0 || enemy.slowTimer > 0;
	context.shadowColor = frozen ? "rgba(95, 220, 255, 0.8)" : "rgba(255, 72, 91, 0.76)";
	context.shadowBlur = frozen ? 18 : 16;
	context.fillStyle = frozen ? "#70dfff" : "#ff586b";
	context.fillRect(enemy.x - halfSize, enemy.y - halfSize, enemy.size, enemy.size);
	context.shadowBlur = 0;
	context.strokeStyle = frozen ? "rgba(222, 250, 255, 0.9)" : "rgba(255, 202, 204, 0.7)";
	context.lineWidth = 1;
	context.strokeRect(enemy.x - halfSize + 0.5, enemy.y - halfSize + 0.5, enemy.size - 1, enemy.size - 1);
	context.fillStyle = frozen ? "rgba(16, 105, 142, 0.7)" : "rgba(102, 14, 35, 0.65)";
	context.fillRect(enemy.x - 3, enemy.y - 3, 6, 6);
	context.restore();

	if (enemy.hp < enemy.maxHp) {
		const barWidth = enemy.size;
		context.fillStyle = "rgba(4, 10, 17, 0.8)";
		context.fillRect(enemy.x - barWidth / 2, enemy.y - halfSize - 6, barWidth, 3);
		context.fillStyle = frozen ? "#83e5ff" : "#ff7886";
		context.fillRect(
			enemy.x - barWidth / 2,
			enemy.y - halfSize - 6,
			barWidth * (enemy.hp / enemy.maxHp),
			3,
		);
	}
}

function drawHitboxes() {
	context.save();
	context.strokeStyle = "rgba(102, 228, 255, 0.8)";
	context.lineWidth = 1;

	context.beginPath();
	context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
	context.stroke();

	for (const enemy of enemies) {
		context.beginPath();
		context.arc(enemy.x, enemy.y, enemy.size * 0.58, 0, Math.PI * 2);
		context.stroke();
	}

	context.strokeStyle = "rgba(117, 215, 255, 0.7)";
	for (const gem of entropyGems) {
		context.beginPath();
		context.arc(gem.x, gem.y, player.radius + gem.radius, 0, Math.PI * 2);
		context.stroke();
	}

	context.restore();
}

function getGameState() {
	if (gameOver) {
		return "gameOver";
	}
	return paused ? "levelUp" : "playing";
}

function drawDebugInfo() {
	const lines = [
		`Player: x ${player.x.toFixed(1)}  y ${player.y.toFixed(1)}`,
		`Enemies: ${enemies.length}  Gems: ${entropyGems.length}  Missiles: ${missiles.length}  Spikes: ${glacialSpikes.length}`,
		`gameState: ${getGameState()}`,
		`Score: ${score}`,
	];
	const lineHeight = 16;
	const padding = 8;
	context.save();
	context.font = "12px Consolas, monospace";
	const panelWidth = Math.max(...lines.map((line) => context.measureText(line).width)) + padding * 2;
	const panelHeight = lines.length * lineHeight + padding * 2;
	context.fillStyle = "rgba(4, 12, 21, 0.78)";
	context.fillRect(10, 10, panelWidth, panelHeight);
	context.fillStyle = "#bfefff";
	lines.forEach((line, index) => {
		context.fillText(line, 10 + padding, 10 + padding + (index + 1) * lineHeight - 3);
	});
	context.restore();
}

function render() {
	drawBackground();
	coldPatches.forEach(drawColdPatch);
	shockwaves.forEach(drawShockwave);
	drawEndothermicField();
	missiles.forEach(drawMissile);
	glacialSpikes.forEach(drawGlacialSpike);
	enemies.forEach(drawEnemy);
	iceBursts.forEach(drawIceBurst);
	entropyGems.forEach(drawEntropyGem);
	drawPlayer();
	drawAimReticle();
	if (showDebug) {
		drawDebugInfo();
		if (showHitbox) {
			drawHitboxes();
		}
	}
}


// ===== ⑤ 게임 루프 =====

function gameLoop(timestamp) {
	const deltaTime = previousTime === 0
		? 0
		: Math.min((timestamp - previousTime) / 1000, 0.05);
	previousTime = timestamp;

	if (!gameOver && !paused) {
		update(deltaTime);
	}
	render();
	requestAnimationFrame(gameLoop);
}


// ===== ⑥ 시동 =====

resetGame();
requestAnimationFrame(gameLoop);

