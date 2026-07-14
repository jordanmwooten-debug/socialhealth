import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import profileRouter from "./profile";
import profilesRouter from "./profiles";
import productsRouter from "./products";
import generationsRouter from "./generations";
import feedbackRouter from "./feedback";
import aiRouter from "./ai";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
// aiRouter is mounted before the profile/products/generations/feedback routers
// (which each apply a blanket `router.use(requireAuth)` with no path scoping,
// so an unauthenticated request would otherwise be rejected by the first such
// router it reaches -- even for an unrelated /ai/* path -- before Express ever
// gets to try aiRouter). The AI endpoints have no `security` requirement in
// the OpenAPI spec and are shared by frontends with no Clerk session of their
// own (e.g. Social Intelligence AI), so they must be reachable first.
router.use(aiRouter);
router.use(profileRouter);
router.use(profilesRouter);
router.use(productsRouter);
router.use(generationsRouter);
router.use(feedbackRouter);

export default router;
