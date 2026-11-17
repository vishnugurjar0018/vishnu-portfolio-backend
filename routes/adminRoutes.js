
import express from "express";

import {
  loginAdmin,
  getAdminProfile,
  updateAdminProfile,
  updateAdminCredentials,
  uploadAdminPhoto,
  deleteAdminPhoto,
} from "../controllers/adminController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminPhotoUpload from "../middleware/adminPhotoUpload.js";

const router = express.Router();

// Public route
router.post("/login", loginAdmin);

// Protected routes
router.get(
  "/profile",
  authMiddleware,
  getAdminProfile
);

router.put(
  "/profile",
  authMiddleware,
  updateAdminProfile
);

router.put(
  "/credentials",
  authMiddleware,
  updateAdminCredentials
);

// Upload profile photo
router.post(
  "/profile/photo",
  authMiddleware,
  adminPhotoUpload.single("profileImage"),
  uploadAdminPhoto
);

// Remove profile photo
router.delete(
  "/profile/photo",
  authMiddleware,
  deleteAdminPhoto
);

export default router;
