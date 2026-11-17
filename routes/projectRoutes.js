
import express from "express";

import {
  createProject,
  getProjects,
  getSingleProject,
  updateProject,
  deleteProject,
  togglePublish,
} from "../controllers/projectController.js";

import { uploadProjectImages } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post("/", uploadProjectImages, createProject);

router.get("/", getProjects);

router.get("/:id", getSingleProject);

router.put("/:id", uploadProjectImages, updateProject);

router.patch("/:id/publish", togglePublish);

router.delete("/:id", deleteProject);

export default router;
