export { HomePage } from './ui/home-page';
// The delegate flow Home's staking card opens (pool → amount → review → result) lives in this
// slice too, which keeps the pages layer under Steiger's 20-slice limit. UI only for now: no pool
// source and no staking transaction exist yet, so every value the app cannot know shows N/A.
export { StakeAmountPage } from './ui/stake-amount-page';
export { StakePoolsPage } from './ui/stake-pools-page';
export { StakeResultPage } from './ui/stake-result-page';
export { StakeReviewPage } from './ui/stake-review-page';
