import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import optimizerRouter from "./optimizer.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(optimizerRouter);

export default router;
