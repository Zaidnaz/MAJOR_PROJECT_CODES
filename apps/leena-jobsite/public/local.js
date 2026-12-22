export const topics = [
  [
    /manual|take control|precision|steer|stuck|drive|clearance/i,
    "In Site control, take control during travel. Hold WASD or the arrow buttons to drive. The clearance ring marks the space needed to turn. If the path is blocked, reverse or pivot, then drive away. Enable Precision for slower docking. Space latches the emergency stop.",
  ],

  [
    /workspace|csv|track (a |the )?robot|route viewer/i,
    "Use Workspace to run the delivery simulation and export the session events. The Route viewer accepts local CSV logs with t, x and y in seconds and metres. The project report supplies totals without the underlying recorded coordinates. There is no live connection.",
  ],
  [
    /warehouse|hospital|replay [ab]\b/i,
    "The warehouse run visited six viewpoints and travelled 28.85 m with 0.017 m return error. The hospital run visited four and travelled 17.98 m with 0.160 m return error. Both were in Isaac Sim, with zero recorded lateral contacts. See section 6.2 and Table 6.1.",
  ],
  [
    /battery|endurance|runtime|top speed|maximum speed/i,
    "The report does not establish measured battery life or a verified top speed for the full-scale platform. Section 6.8 describes an endurance test that remains to be run.",
  ],
  [
    /software model|xacro|footprint|dimension/i,
    "The software model uses a 0.28 by 0.20 by 0.12 metre chassis and a 6 kg body mass parameter. Nav2 plans with a 0.28 by 0.30 metre footprint. These parameters describe the small software prototype in section 4.4.",
  ],
  [
    /payload|carry|weight|100\s*kg|capacity|heavy|mass/i,
    "The full-scale design targets a 100 kg payload and a platform mass of about 60 kg. Both are design figures. The team still needs to weigh the build and test it under load.",
  ],
  [
    /800|stress|fusion|frame|load|deflection|structure|structural/i,
    "In Autodesk Fusion, an 800 N static load produced 4.45 MPa peak von Mises stress and 0.001 mm maximum displacement in the recorded model. This study cannot establish a working payload rating.",
  ],
  [
    /safe|stop|guard|obstacle|arbitrat|brak/i,
    "One command source is selected at a time. Obstacle checks and a final safety layer can block motion if data is stale, tilt exceeds the configured 25 degrees, or permission expires. A software stop still needs physical braking tests.",
  ],
  [
    /replay|result|isaac|simulat|accuracy|how far|test/i,
    "In Isaac Sim, two retained runs covered 28.85 m and 17.98 m. They returned within 0.017 m and 0.160 m of the start respectively, with zero recorded lateral contacts. These numbers apply only to those replays.",
  ],
  [
    /limit|fail|future|next|field|real world/i,
    "Open-ended visual search completed zero of seven trials. The project narrowed the vision model to choosing approved viewpoints. Physical braking, load capacity and field performance still need testing.",
  ],
  [
    /ros|nav|sensor|lidar|slam|mapping|software/i,
    "The software prototype uses ROS 2 Humble, SLAM Toolbox for mapping and Nav2 for navigation. LiDAR scans help identify obstacles. A downward time-of-flight sensor and inertial measurements help check the near field.",
  ],
  [
    /track|skid|turn|wheels/i,
    "The base has two continuous tracks. Driving both at similar speeds moves it straight. Changing their relative speeds turns it. The team still needs to calibrate slip on different surfaces.",
  ],
  [
    /ai\b|vlm|vision|model/i,
    "The vision-language model can choose among prevalidated viewpoints. It cannot command the motors directly. The website assistant is separate from robot control.",
  ],
  [
    /who|team|college|atria/i,
    "Aditya Rajesh, Akhil Shibu, Mahamad Zaid and Mrutyunjaya Mandal worked on the platform at Atria Institute of Technology, Bengaluru, under Dr. Devi Kannan.",
  ],
  [
    /site|construct|material|delivery|use case|transport/i,
    "A proposed task is to move tools from a stores area to a crew at a work zone. The website demonstrates a delivery and a return trip with a simulated obstacle stop. Construction deployment is still a concept.",
  ],
  [
    /hello|hi\b|robot|le+na|project|prototype|compare|difference|overview|explain/i,
    "LEENA is the first prototype, with a raised sensor head for a site inspection concept. The second is a low, black tracked base for material transport. The project studies frame strength, navigation and software checks that can block unsafe motion.",
  ],
];
export function localAnswer(question) {
  return (
    topics.find(([re]) => re.test(question))?.[1] ??
    "I'm on the local project notes and couldn't match that question. Try asking about the two robots, payload, safety checks or simulation results."
  );
}

export function localPlan(task) {
  const dest = [
    /\b(?:zone a|concrete)\b/i,
    /\b(?:zone b|rebar)\b/i,
    /\b(?:zone c|upstairs|upper(?: floor| level| deck)?|second (?:floor|level)|floor (?:2|two)|(?:the|up) stairs)\b/i,
  ].map((r) => r.test(task));
  const cargo = [
    /\b(?:tools?|toolbox|toolkits?)\b/i,
    /\b(?:bricks?|masonry)\b/i,
    /\bpipes?\b/i,
  ].map((r) => r.test(task));
  if (
    dest.filter(Boolean).length === 1 &&
    cargo.filter(Boolean).length === 1 &&
    !/\b(?:not|no|don['’]?t|stop|cancel|without|except|never)\b/i.test(task)
  )
    return {
      dest: ["A", "B", "C"][dest.indexOf(true)],
      payload: cargo.indexOf(true),
      local: true,
    };
}
