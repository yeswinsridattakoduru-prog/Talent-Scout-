export type SignalCategoryKey =
  | "robotics_middleware_and_sim"
  | "autonomy_and_control"
  | "embedded_and_hardware"
  | "teleop_vision_and_edge_ai";

export interface SignalCategoryConfig {
  key: SignalCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
  extensions: string[];
  filenames: string[];
  directories: string[];
  keywords: string[];
}

export const SIGNAL_CATEGORIES: Record<SignalCategoryKey, SignalCategoryConfig> = {
  robotics_middleware_and_sim: {
    key: "robotics_middleware_and_sim",
    label: "Robotics Middleware & Sim",
    shortLabel: "Middleware & Sim",
    description: "ROS 2 packages, robot descriptions, and simulation worlds.",
    extensions: [".urdf", ".xacro", ".sdf", ".world", ".mjcf", ".usd"],
    filenames: ["package.xml", "CMakeLists.txt"],
    directories: ["launch/", "urdf/", "rviz/"],
    keywords: [
      "ros2",
      "rclcpp",
      "rclpy",
      "nav2",
      "moveit",
      "ros2_control",
      "gazebo",
      "isaac-sim",
      "mujoco",
      "foxglove",
      "tf2",
    ],
  },
  autonomy_and_control: {
    key: "autonomy_and_control",
    label: "Autonomy & Control",
    shortLabel: "Autonomy & Control",
    description: "Flight stacks, state estimation, SLAM, and motion planning.",
    extensions: [".msg", ".srv", ".action", ".params"],
    filenames: ["Kconfig"],
    directories: [],
    keywords: [
      "px4",
      "mavlink",
      "mavros",
      "ardupilot",
      "slam",
      "vio",
      "ekf",
      "msckf",
      "mppi",
      "odometry",
      "path-planning",
    ],
  },
  embedded_and_hardware: {
    key: "embedded_and_hardware",
    label: "Embedded & Hardware",
    shortLabel: "Embedded & HW",
    description: "PCBs, CAD/mechanical assemblies, firmware, and actuator buses.",
    extensions: [".kicad_pcb", ".kicad_sch", ".ino", ".step", ".stl"],
    filenames: ["platformio.ini", "sdkconfig", "Makefile"],
    directories: ["firmware/", "pcb/", "cad/"],
    keywords: [
      "stm32",
      "esp32",
      "micro-ros",
      "freertos",
      "zephyr",
      "canbus",
      "uart",
      "spi",
      "i2c",
      "pwm",
      "bldc",
      "odrive",
      "dynamixel",
    ],
  },
  teleop_vision_and_edge_ai: {
    key: "teleop_vision_and_edge_ai",
    label: "Teleop, Vision & Edge AI",
    shortLabel: "Vision & Edge AI",
    description: "Low-latency streaming, edge inference, and robot learning.",
    extensions: [".onnx", ".engine", ".pt"],
    filenames: ["Dockerfile"],
    directories: [],
    keywords: [
      "webrtc",
      "aiortc",
      "livekit",
      "gstreamer",
      "jetson",
      "tensorrt",
      "cuda",
      "opencv",
      "lerobot",
      "vla",
    ],
  },
};

export const SIGNAL_CATEGORY_LIST: SignalCategoryConfig[] = [
  SIGNAL_CATEGORIES.robotics_middleware_and_sim,
  SIGNAL_CATEGORIES.autonomy_and_control,
  SIGNAL_CATEGORIES.embedded_and_hardware,
  SIGNAL_CATEGORIES.teleop_vision_and_edge_ai,
];

export type DetectedStack = Record<SignalCategoryKey, string[]>;

export function emptyDetectedStack(): DetectedStack {
  return {
    robotics_middleware_and_sim: [],
    autonomy_and_control: [],
    embedded_and_hardware: [],
    teleop_vision_and_edge_ai: [],
  };
}

export interface FileSignalMatch {
  category: SignalCategoryKey;
  signal: string;
  matchType: "extension" | "filename" | "directory";
}

/**
 * Inspect a single repository file path and return all matching stack signals.
 */
export function matchFilePathSignals(filePath: string): FileSignalMatch[] {
  const normalized = filePath.toLowerCase();
  const baseName = filePath.split("/").pop() ?? filePath;
  const baseNameLower = baseName.toLowerCase();
  const matches: FileSignalMatch[] = [];

  for (const category of SIGNAL_CATEGORY_LIST) {
    for (const ext of category.extensions) {
      if (baseNameLower.endsWith(ext.toLowerCase())) {
        matches.push({ category: category.key, signal: ext, matchType: "extension" });
      }
    }

    for (const filename of category.filenames) {
      if (baseNameLower === filename.toLowerCase()) {
        matches.push({ category: category.key, signal: filename, matchType: "filename" });
      }
    }

    for (const dir of category.directories) {
      const dirLower = dir.toLowerCase();
      if (normalized.startsWith(dirLower) || normalized.includes(`/${dirLower}`)) {
        matches.push({ category: category.key, signal: dir, matchType: "directory" });
      }
    }
  }

  return matches;
}

/**
 * Scan free text (README, repo metadata, project writeup) for keyword signals
 * as well as referenced file extensions, filenames, and directories.
 */
export function matchTextSignals(text: string): DetectedStack {
  const result = emptyDetectedStack();
  const lower = text.toLowerCase();

  for (const category of SIGNAL_CATEGORY_LIST) {
    const found = new Set<string>();

    for (const kw of category.keywords) {
      const escaped = kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Allow hyphen or underscore or space variations for compound keywords like path-planning / isaac-sim / micro-ros
      const pattern = escaped.replace(/\\-/g, "[-_\\s]");
      const regex = new RegExp(`(^|[^a-z0-9])${pattern}([^a-z0-9]|$)`, "i");
      if (regex.test(lower)) {
        found.add(kw);
      }
    }

    for (const ext of category.extensions) {
      const escaped = ext.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`${escaped}([^a-z0-9]|$)`, "i");
      if (regex.test(lower)) {
        found.add(ext);
      }
    }

    for (const filename of category.filenames) {
      const escaped = filename.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
      if (regex.test(lower)) {
        found.add(filename);
      }
    }

    for (const dir of category.directories) {
      if (lower.includes(dir.toLowerCase())) {
        found.add(dir);
      }
    }

    result[category.key] = Array.from(found);
  }

  return result;
}

export function mergeDetectedStacks(...stacks: DetectedStack[]): DetectedStack {
  const sets: Record<SignalCategoryKey, Set<string>> = {
    robotics_middleware_and_sim: new Set(),
    autonomy_and_control: new Set(),
    embedded_and_hardware: new Set(),
    teleop_vision_and_edge_ai: new Set(),
  };

  for (const stack of stacks) {
    for (const category of SIGNAL_CATEGORY_LIST) {
      for (const item of stack[category.key]) {
        sets[category.key].add(item);
      }
    }
  }

  return {
    robotics_middleware_and_sim: Array.from(sets.robotics_middleware_and_sim),
    autonomy_and_control: Array.from(sets.autonomy_and_control),
    embedded_and_hardware: Array.from(sets.embedded_and_hardware),
    teleop_vision_and_edge_ai: Array.from(sets.teleop_vision_and_edge_ai),
  };
}
