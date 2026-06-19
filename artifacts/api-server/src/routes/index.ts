import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import roomsRouter from "./rooms";
import questionsRouter from "./questions";
import simulationsRouter from "./simulations";
import essaysRouter from "./essays";
import progressRouter from "./progress";
import dashboardRouter from "./dashboard";
import dailyRouter from "./daily";
import achievementsRouter from "./achievements";
import adminRouter from "./admin";
import aiRouter from "./ai/index";
import rankingRouter from "./ranking";
import webhooksRouter from "./webhooks";
import couponsRouter from "./coupons";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(roomsRouter);
router.use(questionsRouter);
router.use(simulationsRouter);
router.use(essaysRouter);
router.use(progressRouter);
router.use(dashboardRouter);
router.use(dailyRouter);
router.use(achievementsRouter);
router.use(adminRouter);
router.use(aiRouter);
router.use(rankingRouter);
router.use(webhooksRouter);
router.use(couponsRouter);

export default router;
