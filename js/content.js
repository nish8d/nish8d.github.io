// All portfolio text lives here. Edit this file to update the site; no logic changes needed.
// Links marked '#TODO' are placeholders: replace them when you have the URLs.
(function (P) {
  P.content = {
    name: 'Nishad Bagul',
    role: 'Data Engineer · DevOps @ Blue',
    pitch: 'I keep CCTV streams and edge pipelines running 24/7, with as little complexity as possible.',

    about: [
      'Data and DevOps engineer building edge-to-server pipelines for AI video analytics.',
      '',
      'I work with Python, Kafka, SQL, Docker and FFmpeg to keep CCTV streaming and device',
      'monitoring running 24/7 on Linux and Windows edge devices, and to make sure they',
      'recover on their own when things break.',
      '',
      'Outside work: co-founded Forjanna (For the Jan), a social impact venture connecting',
      'brands with grassroots causes.',
    ],

    experience: [
      {
        title: 'DevOps & Data Engineer',
        org: 'Blue (Kgraph AI Solutions Pvt Ltd)',
        period: 'Jul 2026 - Present',
        bullets: [
          'Build and deploy Python services and Docker workloads on Linux and Windows edge devices streaming CCTV video 24/7 to AI analytics servers.',
          'Engineer edge data pipelines with Kafka, REST APIs and SQL, plus FFmpeg RTSP/RTMP services with supervision, watchdogs and automatic recovery.',
          'Cut hardware cost by INR 20,000 per site by streaming RTSP from existing Windows machines instead of a dedicated edge device: 5+ sites, ~50 cameras, over INR 1 lakh saved.',
          'Replaced manual health checks and SSH logins with centralized monitoring of device, container and resource health across the fleet.',
          'Run end-to-end deployments across on-premises and hybrid environments: device setup, Docker services, networking, VPN and server-side integration.',
          'Traced failures at a 14-camera site to the video recorder or its network link from ~30,000 log lines, and wrote the incident report.',
        ],
      },
      {
        title: 'DevOps Intern',
        org: 'Blue (Kgraph AI Solutions Pvt Ltd)',
        period: 'Dec 2025 - Jun 2026',
        bullets: [
          'Deployed and configured Linux edge devices across 50+ client sites.',
          'Monitored containerized workloads; troubleshot app, system and network failures in the field.',
          'Designed, deployed and validated AI video-analytics use cases on existing camera infrastructure.',
          'Wrote Bash scripts for deployment and operations.',
        ],
      },
      {
        title: 'IT/Networking Intern',
        org: 'Orchid (IT Department)',
        period: 'Jan 2024 - Apr 2024',
        bullets: ['Supported network operations and site maintenance.'],
      },
    ],

    projects: {
      edgeio: {
        title: 'Edgeio — Edge Device Health Monitoring',
        period: 'Sep 2026',
        stack: 'Python · Kafka · TimescaleDB · FastAPI · React · Docker',
        bullets: [
          'End-to-end telemetry pipeline: Python agents → Kafka → TimescaleDB, served by a FastAPI + React dashboard.',
          'At-least-once delivery, idempotent writes, dead-letter queue, Pydantic schema validation.',
          'On-device spooling survives up to 7 days offline.',
          'In production with a one-command installer; ~240 automated tests in CI, including tests on real Kafka.',
        ],
        link: 'https://github.com/nish8d/edgeio',
        demo: 'https://nish8d.github.io/edgeio/',
      },
      winstream: {
        title: 'Blue Winstream — RTSP-to-RTMP Camera Relay',
        period: 'Jul 2026 - Aug 2026',
        stack: 'Python · FFmpeg · Win32 API',
        bullets: [
          'Windows service relaying RTSP feeds to RTMP 24/7 at ~1% of a CPU core and 17 MB RAM per camera, designed for low-power Intel N100 PCs.',
          'Supervisor with jittered backoff, stall watchdog and Job Object crash containment: streams self-recover.',
          '~70-hour, 50-camera soak test (MediaMTX) with zero errors; all streams back in 33 s after a full outage.',
        ],
        link: 'https://github.com/nish8d/winstreamapp',
        demo: 'https://nish8d.github.io/winstreamapp/', // optional: any project can have one
      },
      blip: {
        title: 'Blip — CCTV Video Compression',
        period: 'Nov 2026 - Present',
        stack: 'Python · CUDA · FFmpeg',
        bullets: [
          'Pre-encoder layer that freezes still blocks so the encoder spends its data on what moves; output is normal H.264.',
          'Six 1080p test clips came out 81% smaller than the source, vs 58% for a plain H.264 re-encode.',
          '~140 fps at 1080p with NVENC on an RTX 5050; CPU and GPU versions produce identical output.',
          'Live RTSP recording: an 8-hour CPU test with two simulated cameras lost no frames.',
        ],
        // no `link`: the repo is private. Add it once a public repo exists; until then the site says "link coming soon".
      },
    },

    skills: {
      'Languages': 'Python, SQL, Bash, PowerShell',
      'Data engineering': 'Apache Kafka, stream processing, ETL pipelines, PostgreSQL, TimescaleDB, FastAPI, REST APIs',
      'Video streaming': 'FFmpeg, GStreamer, RTSP, RTMP, MediaMTX',
      'ML / computer vision': 'CUDA, OCR, optical flow, VLMs, video embeddings',
      'DevOps & networking': 'Docker, Docker Compose, Linux, CI/CD (GitHub Actions), Git, Tailscale VPN, SSH',
    },

    education: [
      { title: 'B.E., Computer Engineering', org: 'Rizvi College of Engineering (University of Mumbai)', detail: 'CGPA 8.84/10', period: '2022 - 2026' },
      { title: 'HSC (FYJC-SYJC)', org: 'Vidyanidhi Junior College', detail: '74%', period: '2020 - 2022' },
    ],

    // `git log`: newest first. `cmd` makes the line clickable; `ref` is the (HEAD -> main) style label.
    timeline: [
      { date: 'Nov 2026', msg: 'feat(blip): CCTV video compression, 81% smaller test clips', cmd: 'cat blip', ref: 'HEAD -> main' },
      { date: 'Sep 2026', msg: 'feat(edgeio): edge device health monitoring, Kafka -> TimescaleDB', cmd: 'cat edgeio' },
      { date: 'Aug 2026', msg: 'feat(winstream): RTSP-to-RTMP relay, ~70h soak with zero errors', cmd: 'cat winstream' },
      { date: 'Jul 2026', msg: 'promote: DevOps & Data Engineer @ Blue', cmd: 'experience', ref: 'tag: v1.0' },
      { date: '2026', msg: 'merge: B.E. Computer Engineering, CGPA 8.84', cmd: 'education' },
      { date: 'Dec 2025', msg: 'join: DevOps Intern @ Blue, 50+ edge sites', cmd: 'experience' },
      { date: 'Jan 2024', msg: 'chore: IT/Networking Intern @ Orchid', cmd: 'experience' },
      { date: '2022', msg: 'init: start B.E. Computer Engineering @ Rizvi', cmd: 'education' },
    ],

    certificates: {
      items: [
        'AWS Academy Cloud Foundations (2025)',
        'Machine Learning Specialization, DeepLearning.AI and Stanford, Coursera (2025)',
        'NPTEL: Cryptography and Network Security (2025), Demystifying Networking (2024)',
      ],
      text: 'view certificates (issued as Nishad Joglekar)',
      link: 'https://drive.google.com/drive/folders/1kQE6LaL1cck7H9LRiBM1tS_zwcNUCwBo?usp=sharing',
    },

    links: {
      email: 'nishadbagul0@gmail.com',
      github: 'https://github.com/nish8d',
      linkedin: 'https://www.linkedin.com/in/nishad8',
      resume: 'assets/NishadB_Resume.pdf',
    },
  };
})(typeof window !== 'undefined' ? (window.Portfolio = window.Portfolio || {}) : global.Portfolio);
