
import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    type: {
      type: String,
      enum: ["graphic-design", "web-development"],
      required: true,
    },

    category: {
      type: String,
      trim: true,
      default: null,
    },

    description: {
      type: String,
      required: true,
    },

    thumbnail: {
      url: {
        type: String,
        required: true,
      },
      publicId: {
        type: String,
        required: true,
      },
    },

    images: [
      {
        url: String,
        publicId: String,
      },
    ],

    liveUrl: {
      type: String,
      default: "",
    },

    technologies: {
      type: [String],
      default: [],
    },

    featured: {
      type: Boolean,
      default: false,
    },

    isPublished: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

const Project = mongoose.model("Project", projectSchema);

export default Project;
