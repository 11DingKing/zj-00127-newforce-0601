const express = require("express");
const router = express.Router();
const { collaborationFacade } = require("../services/collaboration");

router.get("/weights", (req, res) => {
  try {
    const weights = collaborationFacade.getMatchingWeights();
    res.json({
      weights,
      total: Object.values(weights).reduce((a, b) => a + b, 0),
    });
  } catch (error) {
    res.status(500).json({
      message: "Error getting matching weights",
      error: error.message,
    });
  }
});

router.put("/weights", (req, res) => {
  try {
    const weights = req.body;
    collaborationFacade.configureMatchingWeights(weights);
    const updatedWeights = collaborationFacade.getMatchingWeights();
    res.json({
      message: "Matching weights updated successfully",
      weights: updatedWeights,
      total: Object.values(updatedWeights).reduce((a, b) => a + b, 0),
    });
  } catch (error) {
    res.status(500).json({
      message: "Error updating matching weights",
      error: error.message,
    });
  }
});

router.get("/transitions", (req, res) => {
  try {
    const transitions = collaborationFacade.getValidStageTransitions();
    res.json({ transitions });
  } catch (error) {
    res.status(500).json({
      message: "Error getting stage transitions",
      error: error.message,
    });
  }
});

router.post("/score-breakdown", async (req, res) => {
  try {
    const { company, requirement } = req.body;
    if (!company || !requirement) {
      return res.status(400).json({
        message: "Both company and requirement objects are required",
      });
    }
    const breakdown = collaborationFacade.getMatchScoreBreakdown(
      company,
      requirement,
    );
    res.json(breakdown);
  } catch (error) {
    res.status(500).json({
      message: "Error calculating score breakdown",
      error: error.message,
    });
  }
});

router.get("/capacity/:companyId/:capabilityType", async (req, res) => {
  try {
    const { companyId, capabilityType } = req.params;
    const capacity = await collaborationFacade.getCompanyCapacity(
      companyId,
      capabilityType,
    );
    res.json({ capacity });
  } catch (error) {
    res.status(500).json({
      message: "Error getting company capacity",
      error: error.message,
    });
  }
});

router.post(
  "/capacity/refresh/:companyId/:capabilityType",
  async (req, res) => {
    try {
      const { companyId, capabilityType } = req.params;
      const capacity = await collaborationFacade.refreshCapacity(
        companyId,
        capabilityType,
      );
      res.json({
        message: "Capacity ledger refreshed",
        capacity,
      });
    } catch (error) {
      res.status(500).json({
        message: "Error refreshing capacity",
        error: error.message,
      });
    }
  },
);

module.exports = router;
