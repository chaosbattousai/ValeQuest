// Achievements, rewards and stars: what was earned since the last look, and the notices for it.
import { topicStarsOf, recordStars } from "../models/stars.mjs";
import { achievementGallery, earnedAchievements, medalAwards, recordAchievementProgress, recordFinalBossAchievements } from "../models/achievements.mjs";
import { coinsText } from "../models/coins.mjs";
import { createAchievementNotices } from "../views/sheet-view.mjs";
import { currentRules } from "../models/game-rules.mjs";
import { rewardGolems, rewardMission } from "../models/rewards.mjs";

export function createAchievements(app) {
  const { catalog, terms, topics, achievementList: achievements } = app;
  const notify = createAchievementNotices(document.querySelector("#notice-achievement"), document.querySelector("#announcement-achievement"));
  const state = () => ({ catalogue: catalog, terms, data: app.game(), passed: app.passed, attemptSubject: app.subjectOf, achievements });
  const all = () => achievementGallery(state());
  const earnedIds = () => new Set(earnedAchievements(all()).map(item => item.id));
  const announceSince = before => notify(earnedAchievements(all()).filter(item => !before.has(item.id)));
  const reward = (id, name, amount) => ({ id: `reward:${id}`, icon: "coin", label: "Premio", name, context: `+${coinsText(amount)}` });

  return {
    all, earnedIds, announceSince,
    medals: () => medalAwards({ ...state(), items: app.accessories }),
    // Runs an action and announces the achievements it earned.
    during(action) {
      const before = earnedIds();
      action();
      announceSince(before);
    },
    // Rewards are given once (their id is the limit), also for what was done before they existed.
    claimRewards() {
      const game = app.game(), earned = [];
      for (const term of catalog.subjects.flatMap(subject => subject.terms.map(({ id }) => terms[id]))) {
        for (const topic of term.topics) {
          if (app.passed(topic.id) && rewardMission(game, topic.id)) earned.push(reward(`mission:${topic.id}`, `Misión superada: ${topic.name}`, currentRules().missionReward));
        }
        for (const { id, count } of rewardGolems(game, term.id, term.topics.map(topic => topic.id), game.exams ?? [])) {
          earned.push(reward(id, `${id.startsWith("golem-topic:") ? "Gólem de temas elegidos" : "Gólem derrotado"}: ${term.name}`, count));
        }
      }
      if (earned.length) notify(earned);
      return earned.length > 0;
    },
    registerProgress: subject => recordAchievementProgress(app.game(), subject, terms, app.passed),
    // Also what was earned before achievements existed.
    registerAll() {
      const changed = catalog.subjects.map(subject => [recordAchievementProgress(app.game(), subject, terms, app.passed),
        recordFinalBossAchievements(app.game(), subject, terms, app.subjectOf, achievements)].some(Boolean));
      if (changed.some(Boolean)) app.save();
    },
    starsOf: topic => topicStarsOf(app.game(), topic),
    // Raises the best star count of every topic; returns the ones that went up.
    syncStars() {
      const raised = recordStars(app.game(), [...topics.values()].map(entry => entry.topic));
      if (raised.length) app.save();
      return raised;
    }
  };
}
