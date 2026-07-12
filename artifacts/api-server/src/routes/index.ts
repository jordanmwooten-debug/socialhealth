import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import profileRouter from "./profile";
import profilesRouter from "./profiles";
import productsRouter from "./products";
import generationsRouter from "./generations";
import feedbackRouter from "./feedback";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(profileRouter);
router.use(profilesRouter);
router.use(productsRouter);
router.use(generationsRouter);
router.use(feedbackRouter);

export default router;
