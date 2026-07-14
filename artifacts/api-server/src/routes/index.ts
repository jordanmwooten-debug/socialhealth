import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import profileRouter from "./profile";
import profilesRouter from "./profiles";
import productsRouter from "./products";
import generationsRouter from "./generations";
import feedbackRouter from "./feedback";
import aiRouter from "./ai";
import socialConnectionsRouter from "./socialConnections";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
// aiRouter and socialConnectionsRouter are mounted before the
// profile/products/generations/feedback routers (which each apply a blanket
// `router.use(requireAuth)` with no path scoping, so an unauthenticated
// request would otherwise be rejected by the first such router it reaches --
// even for an unrelated /ai/* or /social-connections/* path -- before Express
// ever gets to try them). Neither has a `security` requirement in the OpenAPI
// spec and both are shared by frontends with no Clerk session of their own
// (e.g. Social Intelligence AI), so they must be reachable first.
router.use(aiRouter);
router.use(socialConnectionsRouter);
router.use(profileRouter);
router.use(profilesRouter);
router.use(productsRouter);
router.use(generationsRouter);
router.use(feedbackRouter);

export default router;
