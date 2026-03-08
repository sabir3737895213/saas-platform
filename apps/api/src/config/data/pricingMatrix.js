const PRICING_MATRIX = {
  "AT": {
    "tiling": {
      "unit": "m2",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 30.0,
      "typical": 40.0,
      "high": 55.0
    },
    "painting": {
      "unit": "m2",
      "low": 15.0,
      "typical": 25.0,
      "high": 35.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "electricity": {
      "unit": "hr",
      "low": 40.0,
      "typical": 50.0,
      "high": 70.0
    },
    "flooring": {
      "unit": "m2",
      "low": 30.0,
      "typical": 45.0,
      "high": 65.0
    },
    "masonry": {
      "unit": "m2",
      "low": 50.0,
      "typical": 70.0,
      "high": 100.0
    },
    "roofing": {
      "unit": "m2",
      "low": 70.0,
      "typical": 90.0,
      "high": 130.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "insulation": {
      "unit": "m2",
      "low": 20.0,
      "typical": 30.0,
      "high": 45.0
    },
    "demolition": {
      "unit": "hr",
      "low": 25.0,
      "typical": 35.0,
      "high": 50.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2500.0,
      "typical": 3500.0,
      "high": 5000.0
    }
  },
  "BE": {
    "tiling": {
      "unit": "m2",
      "low": 37.82,
      "typical": 52.0,
      "high": 70.91
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 28.36,
      "typical": 37.82,
      "high": 52.0
    },
    "painting": {
      "unit": "m2",
      "low": 14.18,
      "typical": 23.64,
      "high": 33.09
    },
    "plumbing": {
      "unit": "hr",
      "low": 37.82,
      "typical": 52.0,
      "high": 70.91
    },
    "electricity": {
      "unit": "hr",
      "low": 37.82,
      "typical": 47.27,
      "high": 66.18
    },
    "flooring": {
      "unit": "m2",
      "low": 28.36,
      "typical": 42.55,
      "high": 61.45
    },
    "masonry": {
      "unit": "m2",
      "low": 47.27,
      "typical": 66.18,
      "high": 94.55
    },
    "roofing": {
      "unit": "m2",
      "low": 66.18,
      "typical": 85.09,
      "high": 122.91
    },
    "carpentry": {
      "unit": "hr",
      "low": 37.82,
      "typical": 52.0,
      "high": 70.91
    },
    "insulation": {
      "unit": "m2",
      "low": 18.91,
      "typical": 28.36,
      "high": 42.55
    },
    "demolition": {
      "unit": "hr",
      "low": 23.64,
      "typical": 33.09,
      "high": 47.27
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2363.64,
      "typical": 3309.09,
      "high": 4727.27
    }
  },
  "BG": {
    "tiling": {
      "unit": "m2",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 9.82,
      "typical": 13.09,
      "high": 18.0
    },
    "painting": {
      "unit": "m2",
      "low": 4.91,
      "typical": 8.18,
      "high": 11.45
    },
    "plumbing": {
      "unit": "hr",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "electricity": {
      "unit": "hr",
      "low": 13.09,
      "typical": 16.36,
      "high": 22.91
    },
    "flooring": {
      "unit": "m2",
      "low": 9.82,
      "typical": 14.73,
      "high": 21.27
    },
    "masonry": {
      "unit": "m2",
      "low": 16.36,
      "typical": 22.91,
      "high": 32.73
    },
    "roofing": {
      "unit": "m2",
      "low": 22.91,
      "typical": 29.45,
      "high": 42.55
    },
    "carpentry": {
      "unit": "hr",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "insulation": {
      "unit": "m2",
      "low": 6.55,
      "typical": 9.82,
      "high": 14.73
    },
    "demolition": {
      "unit": "hr",
      "low": 8.18,
      "typical": 11.45,
      "high": 16.36
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 818.18,
      "typical": 1145.45,
      "high": 1636.36
    }
  },
  "HR": {
    "tiling": {
      "unit": "m2",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 15.27,
      "typical": 20.36,
      "high": 28.0
    },
    "painting": {
      "unit": "m2",
      "low": 7.64,
      "typical": 12.73,
      "high": 17.82
    },
    "plumbing": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "electricity": {
      "unit": "hr",
      "low": 20.36,
      "typical": 25.45,
      "high": 35.64
    },
    "flooring": {
      "unit": "m2",
      "low": 15.27,
      "typical": 22.91,
      "high": 33.09
    },
    "masonry": {
      "unit": "m2",
      "low": 25.45,
      "typical": 35.64,
      "high": 50.91
    },
    "roofing": {
      "unit": "m2",
      "low": 35.64,
      "typical": 45.82,
      "high": 66.18
    },
    "carpentry": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "insulation": {
      "unit": "m2",
      "low": 10.18,
      "typical": 15.27,
      "high": 22.91
    },
    "demolition": {
      "unit": "hr",
      "low": 12.73,
      "typical": 17.82,
      "high": 25.45
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1272.73,
      "typical": 1781.82,
      "high": 2545.45
    }
  },
  "CY": {
    "tiling": {
      "unit": "m2",
      "low": 23.27,
      "typical": 32.0,
      "high": 43.64
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 17.45,
      "typical": 23.27,
      "high": 32.0
    },
    "painting": {
      "unit": "m2",
      "low": 8.73,
      "typical": 14.55,
      "high": 20.36
    },
    "plumbing": {
      "unit": "hr",
      "low": 23.27,
      "typical": 32.0,
      "high": 43.64
    },
    "electricity": {
      "unit": "hr",
      "low": 23.27,
      "typical": 29.09,
      "high": 40.73
    },
    "flooring": {
      "unit": "m2",
      "low": 17.45,
      "typical": 26.18,
      "high": 37.82
    },
    "masonry": {
      "unit": "m2",
      "low": 29.09,
      "typical": 40.73,
      "high": 58.18
    },
    "roofing": {
      "unit": "m2",
      "low": 40.73,
      "typical": 52.36,
      "high": 75.64
    },
    "carpentry": {
      "unit": "hr",
      "low": 23.27,
      "typical": 32.0,
      "high": 43.64
    },
    "insulation": {
      "unit": "m2",
      "low": 11.64,
      "typical": 17.45,
      "high": 26.18
    },
    "demolition": {
      "unit": "hr",
      "low": 14.55,
      "typical": 20.36,
      "high": 29.09
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1454.55,
      "typical": 2036.36,
      "high": 2909.09
    }
  },
  "CZ": {
    "tiling": {
      "unit": "m2",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 13.64,
      "typical": 18.18,
      "high": 25.0
    },
    "painting": {
      "unit": "m2",
      "low": 6.82,
      "typical": 11.36,
      "high": 15.91
    },
    "plumbing": {
      "unit": "hr",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "electricity": {
      "unit": "hr",
      "low": 18.18,
      "typical": 22.73,
      "high": 31.82
    },
    "flooring": {
      "unit": "m2",
      "low": 13.64,
      "typical": 20.45,
      "high": 29.55
    },
    "masonry": {
      "unit": "m2",
      "low": 22.73,
      "typical": 31.82,
      "high": 45.45
    },
    "roofing": {
      "unit": "m2",
      "low": 31.82,
      "typical": 40.91,
      "high": 59.09
    },
    "carpentry": {
      "unit": "hr",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "insulation": {
      "unit": "m2",
      "low": 9.09,
      "typical": 13.64,
      "high": 20.45
    },
    "demolition": {
      "unit": "hr",
      "low": 11.36,
      "typical": 15.91,
      "high": 22.73
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1136.36,
      "typical": 1590.91,
      "high": 2272.73
    }
  },
  "DK": {
    "tiling": {
      "unit": "m2",
      "low": 47.27,
      "typical": 65.0,
      "high": 88.64
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 35.45,
      "typical": 47.27,
      "high": 65.0
    },
    "painting": {
      "unit": "m2",
      "low": 17.73,
      "typical": 29.55,
      "high": 41.36
    },
    "plumbing": {
      "unit": "hr",
      "low": 47.27,
      "typical": 65.0,
      "high": 88.64
    },
    "electricity": {
      "unit": "hr",
      "low": 47.27,
      "typical": 59.09,
      "high": 82.73
    },
    "flooring": {
      "unit": "m2",
      "low": 35.45,
      "typical": 53.18,
      "high": 76.82
    },
    "masonry": {
      "unit": "m2",
      "low": 59.09,
      "typical": 82.73,
      "high": 118.18
    },
    "roofing": {
      "unit": "m2",
      "low": 82.73,
      "typical": 106.36,
      "high": 153.64
    },
    "carpentry": {
      "unit": "hr",
      "low": 47.27,
      "typical": 65.0,
      "high": 88.64
    },
    "insulation": {
      "unit": "m2",
      "low": 23.64,
      "typical": 35.45,
      "high": 53.18
    },
    "demolition": {
      "unit": "hr",
      "low": 29.55,
      "typical": 41.36,
      "high": 59.09
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2954.55,
      "typical": 4136.36,
      "high": 5909.09
    }
  },
  "EE": {
    "tiling": {
      "unit": "m2",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 15.27,
      "typical": 20.36,
      "high": 28.0
    },
    "painting": {
      "unit": "m2",
      "low": 7.64,
      "typical": 12.73,
      "high": 17.82
    },
    "plumbing": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "electricity": {
      "unit": "hr",
      "low": 20.36,
      "typical": 25.45,
      "high": 35.64
    },
    "flooring": {
      "unit": "m2",
      "low": 15.27,
      "typical": 22.91,
      "high": 33.09
    },
    "masonry": {
      "unit": "m2",
      "low": 25.45,
      "typical": 35.64,
      "high": 50.91
    },
    "roofing": {
      "unit": "m2",
      "low": 35.64,
      "typical": 45.82,
      "high": 66.18
    },
    "carpentry": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "insulation": {
      "unit": "m2",
      "low": 10.18,
      "typical": 15.27,
      "high": 22.91
    },
    "demolition": {
      "unit": "hr",
      "low": 12.73,
      "typical": 17.82,
      "high": 25.45
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1272.73,
      "typical": 1781.82,
      "high": 2545.45
    }
  },
  "FI": {
    "tiling": {
      "unit": "m2",
      "low": 42.18,
      "typical": 58.0,
      "high": 79.09
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 31.64,
      "typical": 42.18,
      "high": 58.0
    },
    "painting": {
      "unit": "m2",
      "low": 15.82,
      "typical": 26.36,
      "high": 36.91
    },
    "plumbing": {
      "unit": "hr",
      "low": 42.18,
      "typical": 58.0,
      "high": 79.09
    },
    "electricity": {
      "unit": "hr",
      "low": 42.18,
      "typical": 52.73,
      "high": 73.82
    },
    "flooring": {
      "unit": "m2",
      "low": 31.64,
      "typical": 47.45,
      "high": 68.55
    },
    "masonry": {
      "unit": "m2",
      "low": 52.73,
      "typical": 73.82,
      "high": 105.45
    },
    "roofing": {
      "unit": "m2",
      "low": 73.82,
      "typical": 94.91,
      "high": 137.09
    },
    "carpentry": {
      "unit": "hr",
      "low": 42.18,
      "typical": 58.0,
      "high": 79.09
    },
    "insulation": {
      "unit": "m2",
      "low": 21.09,
      "typical": 31.64,
      "high": 47.45
    },
    "demolition": {
      "unit": "hr",
      "low": 26.36,
      "typical": 36.91,
      "high": 52.73
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2636.36,
      "typical": 3690.91,
      "high": 5272.73
    }
  },
  "FR": {
    "tiling": {
      "unit": "m2",
      "low": 36.36,
      "typical": 50.0,
      "high": 68.18
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 27.27,
      "typical": 36.36,
      "high": 50.0
    },
    "painting": {
      "unit": "m2",
      "low": 13.64,
      "typical": 22.73,
      "high": 31.82
    },
    "plumbing": {
      "unit": "hr",
      "low": 36.36,
      "typical": 50.0,
      "high": 68.18
    },
    "electricity": {
      "unit": "hr",
      "low": 36.36,
      "typical": 45.45,
      "high": 63.64
    },
    "flooring": {
      "unit": "m2",
      "low": 27.27,
      "typical": 40.91,
      "high": 59.09
    },
    "masonry": {
      "unit": "m2",
      "low": 45.45,
      "typical": 63.64,
      "high": 90.91
    },
    "roofing": {
      "unit": "m2",
      "low": 63.64,
      "typical": 81.82,
      "high": 118.18
    },
    "carpentry": {
      "unit": "hr",
      "low": 36.36,
      "typical": 50.0,
      "high": 68.18
    },
    "insulation": {
      "unit": "m2",
      "low": 18.18,
      "typical": 27.27,
      "high": 40.91
    },
    "demolition": {
      "unit": "hr",
      "low": 22.73,
      "typical": 31.82,
      "high": 45.45
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2272.73,
      "typical": 3181.82,
      "high": 4545.45
    }
  },
  "DE": {
    "tiling": {
      "unit": "m2",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 30.0,
      "typical": 40.0,
      "high": 55.0
    },
    "painting": {
      "unit": "m2",
      "low": 15.0,
      "typical": 25.0,
      "high": 35.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "electricity": {
      "unit": "hr",
      "low": 40.0,
      "typical": 50.0,
      "high": 70.0
    },
    "flooring": {
      "unit": "m2",
      "low": 30.0,
      "typical": 45.0,
      "high": 65.0
    },
    "masonry": {
      "unit": "m2",
      "low": 50.0,
      "typical": 70.0,
      "high": 100.0
    },
    "roofing": {
      "unit": "m2",
      "low": 70.0,
      "typical": 90.0,
      "high": 130.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "insulation": {
      "unit": "m2",
      "low": 20.0,
      "typical": 30.0,
      "high": 45.0
    },
    "demolition": {
      "unit": "hr",
      "low": 25.0,
      "typical": 35.0,
      "high": 50.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2500.0,
      "typical": 3500.0,
      "high": 5000.0
    }
  },
  "GR": {
    "tiling": {
      "unit": "m2",
      "low": 21.82,
      "typical": 30.0,
      "high": 40.91
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 16.36,
      "typical": 21.82,
      "high": 30.0
    },
    "painting": {
      "unit": "m2",
      "low": 8.18,
      "typical": 13.64,
      "high": 19.09
    },
    "plumbing": {
      "unit": "hr",
      "low": 21.82,
      "typical": 30.0,
      "high": 40.91
    },
    "electricity": {
      "unit": "hr",
      "low": 21.82,
      "typical": 27.27,
      "high": 38.18
    },
    "flooring": {
      "unit": "m2",
      "low": 16.36,
      "typical": 24.55,
      "high": 35.45
    },
    "masonry": {
      "unit": "m2",
      "low": 27.27,
      "typical": 38.18,
      "high": 54.55
    },
    "roofing": {
      "unit": "m2",
      "low": 38.18,
      "typical": 49.09,
      "high": 70.91
    },
    "carpentry": {
      "unit": "hr",
      "low": 21.82,
      "typical": 30.0,
      "high": 40.91
    },
    "insulation": {
      "unit": "m2",
      "low": 10.91,
      "typical": 16.36,
      "high": 24.55
    },
    "demolition": {
      "unit": "hr",
      "low": 13.64,
      "typical": 19.09,
      "high": 27.27
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1363.64,
      "typical": 1909.09,
      "high": 2727.27
    }
  },
  "HU": {
    "tiling": {
      "unit": "m2",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 12.0,
      "typical": 16.0,
      "high": 22.0
    },
    "painting": {
      "unit": "m2",
      "low": 6.0,
      "typical": 10.0,
      "high": 14.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "electricity": {
      "unit": "hr",
      "low": 16.0,
      "typical": 20.0,
      "high": 28.0
    },
    "flooring": {
      "unit": "m2",
      "low": 12.0,
      "typical": 18.0,
      "high": 26.0
    },
    "masonry": {
      "unit": "m2",
      "low": 20.0,
      "typical": 28.0,
      "high": 40.0
    },
    "roofing": {
      "unit": "m2",
      "low": 28.0,
      "typical": 36.0,
      "high": 52.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "insulation": {
      "unit": "m2",
      "low": 8.0,
      "typical": 12.0,
      "high": 18.0
    },
    "demolition": {
      "unit": "hr",
      "low": 10.0,
      "typical": 14.0,
      "high": 20.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1000.0,
      "typical": 1400.0,
      "high": 2000.0
    }
  },
  "IE": {
    "tiling": {
      "unit": "m2",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 32.73,
      "typical": 43.64,
      "high": 60.0
    },
    "painting": {
      "unit": "m2",
      "low": 16.36,
      "typical": 27.27,
      "high": 38.18
    },
    "plumbing": {
      "unit": "hr",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "electricity": {
      "unit": "hr",
      "low": 43.64,
      "typical": 54.55,
      "high": 76.36
    },
    "flooring": {
      "unit": "m2",
      "low": 32.73,
      "typical": 49.09,
      "high": 70.91
    },
    "masonry": {
      "unit": "m2",
      "low": 54.55,
      "typical": 76.36,
      "high": 109.09
    },
    "roofing": {
      "unit": "m2",
      "low": 76.36,
      "typical": 98.18,
      "high": 141.82
    },
    "carpentry": {
      "unit": "hr",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "insulation": {
      "unit": "m2",
      "low": 21.82,
      "typical": 32.73,
      "high": 49.09
    },
    "demolition": {
      "unit": "hr",
      "low": 27.27,
      "typical": 38.18,
      "high": 54.55
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2727.27,
      "typical": 3818.18,
      "high": 5454.55
    }
  },
  "IT": {
    "tiling": {
      "unit": "m2",
      "low": 32.73,
      "typical": 45.0,
      "high": 61.36
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 24.55,
      "typical": 32.73,
      "high": 45.0
    },
    "painting": {
      "unit": "m2",
      "low": 12.27,
      "typical": 20.45,
      "high": 28.64
    },
    "plumbing": {
      "unit": "hr",
      "low": 32.73,
      "typical": 45.0,
      "high": 61.36
    },
    "electricity": {
      "unit": "hr",
      "low": 32.73,
      "typical": 40.91,
      "high": 57.27
    },
    "flooring": {
      "unit": "m2",
      "low": 24.55,
      "typical": 36.82,
      "high": 53.18
    },
    "masonry": {
      "unit": "m2",
      "low": 40.91,
      "typical": 57.27,
      "high": 81.82
    },
    "roofing": {
      "unit": "m2",
      "low": 57.27,
      "typical": 73.64,
      "high": 106.36
    },
    "carpentry": {
      "unit": "hr",
      "low": 32.73,
      "typical": 45.0,
      "high": 61.36
    },
    "insulation": {
      "unit": "m2",
      "low": 16.36,
      "typical": 24.55,
      "high": 36.82
    },
    "demolition": {
      "unit": "hr",
      "low": 20.45,
      "typical": 28.64,
      "high": 40.91
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2045.45,
      "typical": 2863.64,
      "high": 4090.91
    }
  },
  "LV": {
    "tiling": {
      "unit": "m2",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 12.0,
      "typical": 16.0,
      "high": 22.0
    },
    "painting": {
      "unit": "m2",
      "low": 6.0,
      "typical": 10.0,
      "high": 14.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "electricity": {
      "unit": "hr",
      "low": 16.0,
      "typical": 20.0,
      "high": 28.0
    },
    "flooring": {
      "unit": "m2",
      "low": 12.0,
      "typical": 18.0,
      "high": 26.0
    },
    "masonry": {
      "unit": "m2",
      "low": 20.0,
      "typical": 28.0,
      "high": 40.0
    },
    "roofing": {
      "unit": "m2",
      "low": 28.0,
      "typical": 36.0,
      "high": 52.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "insulation": {
      "unit": "m2",
      "low": 8.0,
      "typical": 12.0,
      "high": 18.0
    },
    "demolition": {
      "unit": "hr",
      "low": 10.0,
      "typical": 14.0,
      "high": 20.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1000.0,
      "typical": 1400.0,
      "high": 2000.0
    }
  },
  "LT": {
    "tiling": {
      "unit": "m2",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 12.0,
      "typical": 16.0,
      "high": 22.0
    },
    "painting": {
      "unit": "m2",
      "low": 6.0,
      "typical": 10.0,
      "high": 14.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "electricity": {
      "unit": "hr",
      "low": 16.0,
      "typical": 20.0,
      "high": 28.0
    },
    "flooring": {
      "unit": "m2",
      "low": 12.0,
      "typical": 18.0,
      "high": 26.0
    },
    "masonry": {
      "unit": "m2",
      "low": 20.0,
      "typical": 28.0,
      "high": 40.0
    },
    "roofing": {
      "unit": "m2",
      "low": 28.0,
      "typical": 36.0,
      "high": 52.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 16.0,
      "typical": 22.0,
      "high": 30.0
    },
    "insulation": {
      "unit": "m2",
      "low": 8.0,
      "typical": 12.0,
      "high": 18.0
    },
    "demolition": {
      "unit": "hr",
      "low": 10.0,
      "typical": 14.0,
      "high": 20.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1000.0,
      "typical": 1400.0,
      "high": 2000.0
    }
  },
  "LU": {
    "tiling": {
      "unit": "m2",
      "low": 54.55,
      "typical": 75.0,
      "high": 102.27
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 40.91,
      "typical": 54.55,
      "high": 75.0
    },
    "painting": {
      "unit": "m2",
      "low": 20.45,
      "typical": 34.09,
      "high": 47.73
    },
    "plumbing": {
      "unit": "hr",
      "low": 54.55,
      "typical": 75.0,
      "high": 102.27
    },
    "electricity": {
      "unit": "hr",
      "low": 54.55,
      "typical": 68.18,
      "high": 95.45
    },
    "flooring": {
      "unit": "m2",
      "low": 40.91,
      "typical": 61.36,
      "high": 88.64
    },
    "masonry": {
      "unit": "m2",
      "low": 68.18,
      "typical": 95.45,
      "high": 136.36
    },
    "roofing": {
      "unit": "m2",
      "low": 95.45,
      "typical": 122.73,
      "high": 177.27
    },
    "carpentry": {
      "unit": "hr",
      "low": 54.55,
      "typical": 75.0,
      "high": 102.27
    },
    "insulation": {
      "unit": "m2",
      "low": 27.27,
      "typical": 40.91,
      "high": 61.36
    },
    "demolition": {
      "unit": "hr",
      "low": 34.09,
      "typical": 47.73,
      "high": 68.18
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 3409.09,
      "typical": 4772.73,
      "high": 6818.18
    }
  },
  "MT": {
    "tiling": {
      "unit": "m2",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 19.09,
      "typical": 25.45,
      "high": 35.0
    },
    "painting": {
      "unit": "m2",
      "low": 9.55,
      "typical": 15.91,
      "high": 22.27
    },
    "plumbing": {
      "unit": "hr",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "electricity": {
      "unit": "hr",
      "low": 25.45,
      "typical": 31.82,
      "high": 44.55
    },
    "flooring": {
      "unit": "m2",
      "low": 19.09,
      "typical": 28.64,
      "high": 41.36
    },
    "masonry": {
      "unit": "m2",
      "low": 31.82,
      "typical": 44.55,
      "high": 63.64
    },
    "roofing": {
      "unit": "m2",
      "low": 44.55,
      "typical": 57.27,
      "high": 82.73
    },
    "carpentry": {
      "unit": "hr",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "insulation": {
      "unit": "m2",
      "low": 12.73,
      "typical": 19.09,
      "high": 28.64
    },
    "demolition": {
      "unit": "hr",
      "low": 15.91,
      "typical": 22.27,
      "high": 31.82
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1590.91,
      "typical": 2227.27,
      "high": 3181.82
    }
  },
  "NL": {
    "tiling": {
      "unit": "m2",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 30.0,
      "typical": 40.0,
      "high": 55.0
    },
    "painting": {
      "unit": "m2",
      "low": 15.0,
      "typical": 25.0,
      "high": 35.0
    },
    "plumbing": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "electricity": {
      "unit": "hr",
      "low": 40.0,
      "typical": 50.0,
      "high": 70.0
    },
    "flooring": {
      "unit": "m2",
      "low": 30.0,
      "typical": 45.0,
      "high": 65.0
    },
    "masonry": {
      "unit": "m2",
      "low": 50.0,
      "typical": 70.0,
      "high": 100.0
    },
    "roofing": {
      "unit": "m2",
      "low": 70.0,
      "typical": 90.0,
      "high": 130.0
    },
    "carpentry": {
      "unit": "hr",
      "low": 40.0,
      "typical": 55.0,
      "high": 75.0
    },
    "insulation": {
      "unit": "m2",
      "low": 20.0,
      "typical": 30.0,
      "high": 45.0
    },
    "demolition": {
      "unit": "hr",
      "low": 25.0,
      "typical": 35.0,
      "high": 50.0
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2500.0,
      "typical": 3500.0,
      "high": 5000.0
    }
  },
  "PL": {
    "tiling": {
      "unit": "m2",
      "low": 14.55,
      "typical": 20.0,
      "high": 27.27
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 10.91,
      "typical": 14.55,
      "high": 20.0
    },
    "painting": {
      "unit": "m2",
      "low": 5.45,
      "typical": 9.09,
      "high": 12.73
    },
    "plumbing": {
      "unit": "hr",
      "low": 14.55,
      "typical": 20.0,
      "high": 27.27
    },
    "electricity": {
      "unit": "hr",
      "low": 14.55,
      "typical": 18.18,
      "high": 25.45
    },
    "flooring": {
      "unit": "m2",
      "low": 10.91,
      "typical": 16.36,
      "high": 23.64
    },
    "masonry": {
      "unit": "m2",
      "low": 18.18,
      "typical": 25.45,
      "high": 36.36
    },
    "roofing": {
      "unit": "m2",
      "low": 25.45,
      "typical": 32.73,
      "high": 47.27
    },
    "carpentry": {
      "unit": "hr",
      "low": 14.55,
      "typical": 20.0,
      "high": 27.27
    },
    "insulation": {
      "unit": "m2",
      "low": 7.27,
      "typical": 10.91,
      "high": 16.36
    },
    "demolition": {
      "unit": "hr",
      "low": 9.09,
      "typical": 12.73,
      "high": 18.18
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 909.09,
      "typical": 1272.73,
      "high": 1818.18
    }
  },
  "PT": {
    "tiling": {
      "unit": "m2",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 15.27,
      "typical": 20.36,
      "high": 28.0
    },
    "painting": {
      "unit": "m2",
      "low": 7.64,
      "typical": 12.73,
      "high": 17.82
    },
    "plumbing": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "electricity": {
      "unit": "hr",
      "low": 20.36,
      "typical": 25.45,
      "high": 35.64
    },
    "flooring": {
      "unit": "m2",
      "low": 15.27,
      "typical": 22.91,
      "high": 33.09
    },
    "masonry": {
      "unit": "m2",
      "low": 25.45,
      "typical": 35.64,
      "high": 50.91
    },
    "roofing": {
      "unit": "m2",
      "low": 35.64,
      "typical": 45.82,
      "high": 66.18
    },
    "carpentry": {
      "unit": "hr",
      "low": 20.36,
      "typical": 28.0,
      "high": 38.18
    },
    "insulation": {
      "unit": "m2",
      "low": 10.18,
      "typical": 15.27,
      "high": 22.91
    },
    "demolition": {
      "unit": "hr",
      "low": 12.73,
      "typical": 17.82,
      "high": 25.45
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1272.73,
      "typical": 1781.82,
      "high": 2545.45
    }
  },
  "RO": {
    "tiling": {
      "unit": "m2",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 9.82,
      "typical": 13.09,
      "high": 18.0
    },
    "painting": {
      "unit": "m2",
      "low": 4.91,
      "typical": 8.18,
      "high": 11.45
    },
    "plumbing": {
      "unit": "hr",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "electricity": {
      "unit": "hr",
      "low": 13.09,
      "typical": 16.36,
      "high": 22.91
    },
    "flooring": {
      "unit": "m2",
      "low": 9.82,
      "typical": 14.73,
      "high": 21.27
    },
    "masonry": {
      "unit": "m2",
      "low": 16.36,
      "typical": 22.91,
      "high": 32.73
    },
    "roofing": {
      "unit": "m2",
      "low": 22.91,
      "typical": 29.45,
      "high": 42.55
    },
    "carpentry": {
      "unit": "hr",
      "low": 13.09,
      "typical": 18.0,
      "high": 24.55
    },
    "insulation": {
      "unit": "m2",
      "low": 6.55,
      "typical": 9.82,
      "high": 14.73
    },
    "demolition": {
      "unit": "hr",
      "low": 8.18,
      "typical": 11.45,
      "high": 16.36
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 818.18,
      "typical": 1145.45,
      "high": 1636.36
    }
  },
  "SK": {
    "tiling": {
      "unit": "m2",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 13.64,
      "typical": 18.18,
      "high": 25.0
    },
    "painting": {
      "unit": "m2",
      "low": 6.82,
      "typical": 11.36,
      "high": 15.91
    },
    "plumbing": {
      "unit": "hr",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "electricity": {
      "unit": "hr",
      "low": 18.18,
      "typical": 22.73,
      "high": 31.82
    },
    "flooring": {
      "unit": "m2",
      "low": 13.64,
      "typical": 20.45,
      "high": 29.55
    },
    "masonry": {
      "unit": "m2",
      "low": 22.73,
      "typical": 31.82,
      "high": 45.45
    },
    "roofing": {
      "unit": "m2",
      "low": 31.82,
      "typical": 40.91,
      "high": 59.09
    },
    "carpentry": {
      "unit": "hr",
      "low": 18.18,
      "typical": 25.0,
      "high": 34.09
    },
    "insulation": {
      "unit": "m2",
      "low": 9.09,
      "typical": 13.64,
      "high": 20.45
    },
    "demolition": {
      "unit": "hr",
      "low": 11.36,
      "typical": 15.91,
      "high": 22.73
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1136.36,
      "typical": 1590.91,
      "high": 2272.73
    }
  },
  "SI": {
    "tiling": {
      "unit": "m2",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 19.09,
      "typical": 25.45,
      "high": 35.0
    },
    "painting": {
      "unit": "m2",
      "low": 9.55,
      "typical": 15.91,
      "high": 22.27
    },
    "plumbing": {
      "unit": "hr",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "electricity": {
      "unit": "hr",
      "low": 25.45,
      "typical": 31.82,
      "high": 44.55
    },
    "flooring": {
      "unit": "m2",
      "low": 19.09,
      "typical": 28.64,
      "high": 41.36
    },
    "masonry": {
      "unit": "m2",
      "low": 31.82,
      "typical": 44.55,
      "high": 63.64
    },
    "roofing": {
      "unit": "m2",
      "low": 44.55,
      "typical": 57.27,
      "high": 82.73
    },
    "carpentry": {
      "unit": "hr",
      "low": 25.45,
      "typical": 35.0,
      "high": 47.73
    },
    "insulation": {
      "unit": "m2",
      "low": 12.73,
      "typical": 19.09,
      "high": 28.64
    },
    "demolition": {
      "unit": "hr",
      "low": 15.91,
      "typical": 22.27,
      "high": 31.82
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1590.91,
      "typical": 2227.27,
      "high": 3181.82
    }
  },
  "ES": {
    "tiling": {
      "unit": "m2",
      "low": 29.09,
      "typical": 40.0,
      "high": 54.55
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 21.82,
      "typical": 29.09,
      "high": 40.0
    },
    "painting": {
      "unit": "m2",
      "low": 10.91,
      "typical": 18.18,
      "high": 25.45
    },
    "plumbing": {
      "unit": "hr",
      "low": 29.09,
      "typical": 40.0,
      "high": 54.55
    },
    "electricity": {
      "unit": "hr",
      "low": 29.09,
      "typical": 36.36,
      "high": 50.91
    },
    "flooring": {
      "unit": "m2",
      "low": 21.82,
      "typical": 32.73,
      "high": 47.27
    },
    "masonry": {
      "unit": "m2",
      "low": 36.36,
      "typical": 50.91,
      "high": 72.73
    },
    "roofing": {
      "unit": "m2",
      "low": 50.91,
      "typical": 65.45,
      "high": 94.55
    },
    "carpentry": {
      "unit": "hr",
      "low": 29.09,
      "typical": 40.0,
      "high": 54.55
    },
    "insulation": {
      "unit": "m2",
      "low": 14.55,
      "typical": 21.82,
      "high": 32.73
    },
    "demolition": {
      "unit": "hr",
      "low": 18.18,
      "typical": 25.45,
      "high": 36.36
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 1818.18,
      "typical": 2545.45,
      "high": 3636.36
    }
  },
  "SE": {
    "tiling": {
      "unit": "m2",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 32.73,
      "typical": 43.64,
      "high": 60.0
    },
    "painting": {
      "unit": "m2",
      "low": 16.36,
      "typical": 27.27,
      "high": 38.18
    },
    "plumbing": {
      "unit": "hr",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "electricity": {
      "unit": "hr",
      "low": 43.64,
      "typical": 54.55,
      "high": 76.36
    },
    "flooring": {
      "unit": "m2",
      "low": 32.73,
      "typical": 49.09,
      "high": 70.91
    },
    "masonry": {
      "unit": "m2",
      "low": 54.55,
      "typical": 76.36,
      "high": 109.09
    },
    "roofing": {
      "unit": "m2",
      "low": 76.36,
      "typical": 98.18,
      "high": 141.82
    },
    "carpentry": {
      "unit": "hr",
      "low": 43.64,
      "typical": 60.0,
      "high": 81.82
    },
    "insulation": {
      "unit": "m2",
      "low": 21.82,
      "typical": 32.73,
      "high": 49.09
    },
    "demolition": {
      "unit": "hr",
      "low": 27.27,
      "typical": 38.18,
      "high": 54.55
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 2727.27,
      "typical": 3818.18,
      "high": 5454.55
    }
  },
  "CH": {
    "tiling": {
      "unit": "m2",
      "low": 69.09,
      "typical": 95.0,
      "high": 129.55
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 51.82,
      "typical": 69.09,
      "high": 95.0
    },
    "painting": {
      "unit": "m2",
      "low": 25.91,
      "typical": 43.18,
      "high": 60.45
    },
    "plumbing": {
      "unit": "hr",
      "low": 69.09,
      "typical": 95.0,
      "high": 129.55
    },
    "electricity": {
      "unit": "hr",
      "low": 69.09,
      "typical": 86.36,
      "high": 120.91
    },
    "flooring": {
      "unit": "m2",
      "low": 51.82,
      "typical": 77.73,
      "high": 112.27
    },
    "masonry": {
      "unit": "m2",
      "low": 86.36,
      "typical": 120.91,
      "high": 172.73
    },
    "roofing": {
      "unit": "m2",
      "low": 120.91,
      "typical": 155.45,
      "high": 224.55
    },
    "carpentry": {
      "unit": "hr",
      "low": 69.09,
      "typical": 95.0,
      "high": 129.55
    },
    "insulation": {
      "unit": "m2",
      "low": 34.55,
      "typical": 51.82,
      "high": 77.73
    },
    "demolition": {
      "unit": "hr",
      "low": 43.18,
      "typical": 60.45,
      "high": 86.36
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 4318.18,
      "typical": 6045.45,
      "high": 8636.36
    }
  },
  "MA": {
    "tiling": {
      "unit": "m2",
      "low": 10.91,
      "typical": 15.0,
      "high": 20.45
    },
    "plaster_drywall": {
      "unit": "m2",
      "low": 8.18,
      "typical": 10.91,
      "high": 15.0
    },
    "painting": {
      "unit": "m2",
      "low": 4.09,
      "typical": 6.82,
      "high": 9.55
    },
    "plumbing": {
      "unit": "hr",
      "low": 10.91,
      "typical": 15.0,
      "high": 20.45
    },
    "electricity": {
      "unit": "hr",
      "low": 10.91,
      "typical": 13.64,
      "high": 19.09
    },
    "flooring": {
      "unit": "m2",
      "low": 8.18,
      "typical": 12.27,
      "high": 17.73
    },
    "masonry": {
      "unit": "m2",
      "low": 13.64,
      "typical": 19.09,
      "high": 27.27
    },
    "roofing": {
      "unit": "m2",
      "low": 19.09,
      "typical": 24.55,
      "high": 35.45
    },
    "carpentry": {
      "unit": "hr",
      "low": 10.91,
      "typical": 15.0,
      "high": 20.45
    },
    "insulation": {
      "unit": "m2",
      "low": 5.45,
      "typical": 8.18,
      "high": 12.27
    },
    "demolition": {
      "unit": "hr",
      "low": 6.82,
      "typical": 9.55,
      "high": 13.64
    },
    "kitchen_install": {
      "unit": "unit",
      "low": 681.82,
      "typical": 954.55,
      "high": 1363.64
    }
  }
};

module.exports = { PRICING_MATRIX };
