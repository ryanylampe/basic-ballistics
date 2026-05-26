let trajectoryChart = null;

const velocityModeSelect = document.getElementById("velocityMode");
const knownVelocitySection = document.getElementById("knownVelocitySection");
const estimatedVelocitySection = document.getElementById("estimatedVelocitySection");
const zeroPresetSelect = document.getElementById("zeroPreset");
const customZeroSection = document.getElementById("customZeroSection");

const chartControlIds = [
  "showLineOfSight",
  "showProjectilePath",
  "showVelocity",
  "showThreshold",
  "showZeroIntersections",
  "showVitalZone",
  "showDataPoints"
];

const comparisonColors = {
  25: "rgba(167, 139, 250, 0.95)",
  36: "rgba(45, 212, 191, 0.95)",
  50: "rgba(250, 204, 21, 0.95)",
  100: "rgba(251, 146, 60, 0.95)"
};

const chartTheme = {
  background: "#111827",
  grid: "rgba(148, 163, 184, 0.16)",
  text: "rgba(226, 232, 240, 0.92)",
  mutedText: "rgba(203, 213, 225, 0.82)",
  lineOfSight: "rgba(96, 165, 250, 0.95)",
  projectile: "rgba(251, 146, 60, 1)",
  velocity: "rgba(248, 113, 113, 0.95)",
  threshold: "rgba(74, 222, 128, 0.9)",
  zero: "rgba(34, 197, 94, 1)",
  vitalFill: "rgba(34, 197, 94, 0.08)",
  vitalBorder: "rgba(34, 197, 94, 0.38)"
};

const modernChartPlugin = {
  id: "modernChartPlugin",
  beforeDraw(chart, args, pluginOptions) {
    const {ctx, chartArea} = chart;
    if (!chartArea) return;

    ctx.save();
    ctx.fillStyle = chartTheme.background;
    ctx.fillRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
    ctx.restore();

    if (!pluginOptions.showVitalZone) return;

    const yScale = chart.scales.y;
    const top = yScale.getPixelForValue(pluginOptions.vitalRadius);
    const bottom = yScale.getPixelForValue(-pluginOptions.vitalRadius);

    ctx.save();
    ctx.fillStyle = chartTheme.vitalFill;
    ctx.fillRect(chartArea.left, top, chartArea.right - chartArea.left, bottom - top);
    ctx.strokeStyle = chartTheme.vitalBorder;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(chartArea.left, top);
    ctx.lineTo(chartArea.right, top);
    ctx.moveTo(chartArea.left, bottom);
    ctx.lineTo(chartArea.right, bottom);
    ctx.stroke();
    ctx.restore();
  }
};

Chart.register(modernChartPlugin);

function updateVelocityInputs() {
  const velocityMode = velocityModeSelect.value;

  if (velocityMode === "known") {
    knownVelocitySection.classList.remove("hidden");
    estimatedVelocitySection.classList.add("hidden");
  } else {
    knownVelocitySection.classList.add("hidden");
    estimatedVelocitySection.classList.remove("hidden");
  }
}

function updateZeroInputs() {
  if (zeroPresetSelect.value === "custom") {
    customZeroSection.classList.remove("hidden");
  } else {
    customZeroSection.classList.add("hidden");
  }
}

function getZeroDistance() {
  if (zeroPresetSelect.value === "custom") {
    return Number(document.getElementById("customZero").value);
  }

  return Number(zeroPresetSelect.value);
}

function getVelocity() {
  const velocityMode = velocityModeSelect.value;

  if (velocityMode === "known") {
    const knownVelocity = Number(document.getElementById("knownVelocity").value);

    return {
      velocity: knownVelocity,
      note: `Muzzle velocity used: ${knownVelocity.toFixed(0)} fps.`
    };
  }

  const advertisedVelocity = Number(document.getElementById("advertisedVelocity").value);
  const testBarrelLength = Number(document.getElementById("testBarrelLength").value);
  const barrelLength = Number(document.getElementById("barrelLength").value);
  const fpsLossPerInch = Number(document.getElementById("fpsLossPerInch").value);

  const estimatedVelocity =
    advertisedVelocity - ((testBarrelLength - barrelLength) * fpsLossPerInch);

  return {
    velocity: estimatedVelocity,
    note: `Estimated muzzle velocity used: ${estimatedVelocity.toFixed(0)} fps. Actual velocity varies by ammo, barrel, suppressor, chamber, temperature, and lot.`
  };
}

function getChartControls() {
  return {
    showLineOfSight: document.getElementById("showLineOfSight").checked,
    showProjectilePath: document.getElementById("showProjectilePath").checked,
    showVelocity: document.getElementById("showVelocity").checked,
    showThreshold: document.getElementById("showThreshold").checked,
    showZeroIntersections: document.getElementById("showZeroIntersections").checked,
    showVitalZone: document.getElementById("showVitalZone").checked,
    showDataPoints: document.getElementById("showDataPoints").checked
  };
}

function getComparisonZeros(primaryZero) {
  return Array.from(document.querySelectorAll(".compare-zero:checked"))
    .map(checkbox => Number(checkbox.value))
    .filter(zero => zero !== primaryZero);
}

function calculateTheta(zeroYards, velocity, hobFeet, g) {
  const zeroFeet = zeroYards * 3;
  return (hobFeet + (g * zeroFeet ** 2) / (2 * velocity ** 2)) / zeroFeet;
}

function calculatePathForZero(zeroYards, velocity, hobFeet, distances, g) {
  const theta = calculateTheta(zeroYards, velocity, hobFeet, g);

  return distances.map(function (yards) {
    const x = yards * 3;
    const yFeet = x * theta - (g * x ** 2) / (2 * velocity ** 2) - hobFeet;

    return {
      x: yards,
      y: yFeet * 12
    };
  });
}

function findZeroPoints(chartPath) {
  const zeroPoints = [];

  for (let i = 1; i < chartPath.length; i++) {
    const x1 = chartPath[i - 1].x;
    const y1 = chartPath[i - 1].y;
    const x2 = chartPath[i].x;
    const y2 = chartPath[i].y;

    if ((y1 < 0 && y2 > 0) || (y1 > 0 && y2 < 0) || y2 === 0) {
      const zeroYards = x1 + (0 - y1) * (x2 - x1) / (y2 - y1);

      zeroPoints.push({
        x: zeroYards,
        y: 0
      });
    }
  }

  return zeroPoints;
}

function calculateBallistics() {
  const velocityResult = getVelocity();
  const velocity = velocityResult.velocity;

  document.getElementById("velocityNote").textContent = velocityResult.note;

  const weight = Number(document.getElementById("weight").value);
  const hob = Number(document.getElementById("hob").value);
  const zero = getZeroDistance();
  const vitalZone = Number(document.getElementById("vitalZone").value);

  const g = 32.174;
  const hobFeet = hob / 12;
  const distances = [0, 10, 25, 36, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500];
  const table = document.getElementById("trajectoryTable");

  table.innerHTML = "";

  const chartPath = calculatePathForZero(zero, velocity, hobFeet, distances, g);
  const chartVelocity = [];
  let fps2500Distance = null;

  distances.forEach(function (yards, index) {
    const pathInches = chartPath[index].y;

    // Simple velocity loss model for now.
    const velocityLossPerYard = 2.3;
    const currentVelocity = velocity - (yards * velocityLossPerYard);

    if (fps2500Distance === null && currentVelocity <= 2500) {
      fps2500Distance = yards;
    }

    chartVelocity.push({ x: yards, y: currentVelocity });

    const energy = (weight * currentVelocity ** 2) / 450240;

    // Holdover is the correction needed to bring point of impact back to line of sight.
    // Positive values mean the shooter needs to hold above the target.
    const holdoverInches = -pathInches;

    const inchesPerMoa = yards > 0 ? 1.047 * (yards / 100) : null;
    const inchesPerMil = yards > 0 ? 3.6 * (yards / 100) : null;

    const holdoverMoa = inchesPerMoa ? holdoverInches / inchesPerMoa : null;
    const holdoverMils = inchesPerMil ? holdoverInches / inchesPerMil : null;

    // Simple time of flight estimate using average velocity from muzzle to this distance.
    const distanceFeet = yards * 3;
    const averageVelocity = (velocity + currentVelocity) / 2;
    const timeOfFlight = averageVelocity > 0 ? distanceFeet / averageVelocity : null;

    const rowClass = yards === zero ? "zero-row" : "";

    const row = `
      <tr class="${rowClass}">
        <td>${yards}</td>
        <td>${pathInches.toFixed(2)}</td>
        <td>${currentVelocity.toFixed(0)}</td>
        <td>${energy.toFixed(0)}</td>
        <td>${holdoverInches.toFixed(2)}</td>
        <td>${holdoverMoa !== null ? holdoverMoa.toFixed(2) : "--"}</td>
        <td>${holdoverMils !== null ? holdoverMils.toFixed(2) : "--"}</td>
        <td>${timeOfFlight !== null ? timeOfFlight.toFixed(3) : "--"}</td>
      </tr>
    `;

    table.innerHTML += row;
  });

  const zeroPoints = findZeroPoints(chartPath);
  const nearZero = zeroPoints.length > 0 ? zeroPoints[0].x : null;
  const farZero = zeroPoints.length > 1 ? zeroPoints[1].x : null;

  const maxPoint = chartPath.reduce((a, b) => b.y > a.y ? b : a);
  const vitalRadius = vitalZone / 2;

  let mpbrStart = null;
  let mpbrEnd = null;

  for (let i = 0; i < chartPath.length; i++) {
    const point = chartPath[i];

    if (mpbrStart === null && point.y >= -vitalRadius && point.y <= vitalRadius) {
      mpbrStart = point.x;
    }

    if (mpbrStart !== null && Math.abs(point.y) <= vitalRadius) {
      mpbrEnd = point.x;
    }

    if (mpbrStart !== null && point.y < -vitalRadius) {
      if (i > 0) {
        const prev = chartPath[i - 1];
        mpbrEnd = prev.x + (-vitalRadius - prev.y) * (point.x - prev.x) / (point.y - prev.y);
      }
      break;
    }
  }

  document.getElementById("trajectorySummary").innerHTML = `
    <div><strong>Near Zero:</strong> ${nearZero ? nearZero.toFixed(1) + ' yd' : '--'}</div>
    <div><strong>Far Zero:</strong> ${farZero ? farZero.toFixed(1) + ' yd' : '--'}</div>
    <div><strong>Maximum Ordinate:</strong> ${maxPoint.y.toFixed(2)}" @ ${maxPoint.x} yd</div>
    <div><strong>2500 FPS Range:</strong> ${fps2500Distance !== null ? fps2500Distance + ' yd' : '--'}</div>
    <div><strong>Mean Point Blank Range:</strong> ${mpbrEnd !== null ? `${mpbrStart}–${mpbrEnd.toFixed(0)} yd (${vitalZone}" zone)` : '--'}</div>
  `;

  const chartControls = getChartControls();
  const comparisonZeros = getComparisonZeros(zero);

  const yValues = chartPath.map(point => point.y);
  comparisonZeros.forEach(function (comparisonZero) {
    const comparisonPath = calculatePathForZero(comparisonZero, velocity, hobFeet, distances, g);
    comparisonPath.forEach(point => yValues.push(point.y));
  });

  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);

  const velocityMarker = fps2500Distance !== null
    ? [
        { x: fps2500Distance, y: yMin },
        { x: fps2500Distance, y: yMax }
      ]
    : [];

  const datasets = [];

  if (chartControls.showLineOfSight) {
    datasets.push({
      label: "Line of Sight / Zero Line",
      data: [
        { x: 0, y: 0 },
        { x: 500, y: 0 }
      ],
      borderColor: chartTheme.lineOfSight,
      borderWidth: 2,
      borderDash: [8, 6],
      pointRadius: 0,
      yAxisID: "y"
    });
  }

  if (chartControls.showProjectilePath) {
    datasets.push({
      label: `Projectile Path (${zero} yd zero)`,
      data: chartPath,
      borderColor: chartTheme.projectile,
      borderWidth: 4,
      tension: 0.38,
      pointRadius: chartControls.showDataPoints ? 3 : 0,
      pointHoverRadius: 6,
      yAxisID: "y"
    });
  }

  comparisonZeros.forEach(function (comparisonZero) {
    const comparisonPath = calculatePathForZero(comparisonZero, velocity, hobFeet, distances, g);

    datasets.push({
      label: `Comparison: ${comparisonZero} yd zero`,
      data: comparisonPath,
      borderColor: comparisonColors[comparisonZero] || "rgba(90, 90, 90, 0.8)",
      borderWidth: 2,
      borderDash: [8, 5],
      tension: 0.38,
      pointRadius: chartControls.showDataPoints ? 2 : 0,
      pointHoverRadius: 5,
      yAxisID: "y"
    });
  });

  if (chartControls.showVelocity) {
    datasets.push({
      label: "Velocity (fps)",
      data: chartVelocity,
      borderColor: chartTheme.velocity,
      borderWidth: 3,
      tension: 0.35,
      pointRadius: chartControls.showDataPoints ? 3 : 0,
      pointHoverRadius: 6,
      yAxisID: "y1"
    });
  }

  if (chartControls.showThreshold) {
    datasets.push({
      label: "2500 FPS Threshold",
      data: velocityMarker,
      borderColor: chartTheme.threshold,
      borderWidth: 2,
      borderDash: [4, 4],
      pointRadius: 0,
      yAxisID: "y"
    });
  }

  if (chartControls.showZeroIntersections) {
    datasets.push({
      label: "Zero Intersections",
      data: zeroPoints,
      type: "scatter",
      backgroundColor: chartTheme.zero,
      borderColor: "rgba(220, 252, 231, 0.95)",
      pointRadius: 8,
      pointHoverRadius: 10,
      yAxisID: "y"
    });
  }

  const ctx = document.getElementById("trajectoryChart");

  if (trajectoryChart !== null) {
    trajectoryChart.destroy();
  }

  trajectoryChart = new Chart(ctx, {
    type: "line",
    data: {
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      parsing: false,
      interaction: {
        mode: "nearest",
        intersect: false
      },
      plugins: {
        legend: {
          position: "top",
          labels: {
            color: chartTheme.text,
            usePointStyle: true,
            boxWidth: 10,
            padding: 18
          }
        },
        tooltip: {
          backgroundColor: "rgba(15, 23, 42, 0.96)",
          titleColor: "#f8fafc",
          bodyColor: "#e2e8f0",
          borderColor: "rgba(148, 163, 184, 0.35)",
          borderWidth: 1,
          padding: 12,
          displayColors: true,
          callbacks: {
            label(context) {
              const label = context.dataset.label || "";
              const yards = context.parsed.x;
              const value = context.parsed.y;
              const unit = context.dataset.yAxisID === "y1" ? "fps" : "in";
              return `${label}: ${yards} yd, ${value.toFixed(unit === "fps" ? 0 : 2)} ${unit}`;
            }
          }
        },
        modernChartPlugin: {
          showVitalZone: chartControls.showVitalZone,
          vitalRadius: vitalRadius
        }
      },
      scales: {
        x: {
          type: "linear",
          min: 0,
          max: 500,
          title: {
            display: true,
            text: "Distance (yards)",
            color: chartTheme.text,
            font: { weight: "bold" }
          },
          ticks: {
            stepSize: 50,
            color: chartTheme.mutedText
          },
          grid: {
            color: chartTheme.grid,
            tickColor: chartTheme.grid
          },
          border: {
            color: "rgba(148, 163, 184, 0.25)"
          }
        },
        y: {
          title: {
            display: true,
            text: "Path (inches)",
            color: chartTheme.text,
            font: { weight: "bold" }
          },
          ticks: {
            color: chartTheme.mutedText
          },
          grid: {
            color: chartTheme.grid,
            tickColor: chartTheme.grid
          },
          border: {
            color: "rgba(148, 163, 184, 0.25)"
          }
        },
        y1: {
          position: "right",
          display: chartControls.showVelocity,
          title: {
            display: chartControls.showVelocity,
            text: "Velocity (fps)",
            color: chartTheme.text,
            font: { weight: "bold" }
          },
          ticks: {
            color: chartTheme.mutedText
          },
          grid: {
            drawOnChartArea: false
          },
          border: {
            color: "rgba(148, 163, 184, 0.25)"
          }
        }
      }
    }
  });
}

velocityModeSelect.addEventListener("change", updateVelocityInputs);
zeroPresetSelect.addEventListener("change", updateZeroInputs);
document.getElementById("calculate").addEventListener("click", calculateBallistics);

chartControlIds.forEach(function (id) {
  document.getElementById(id).addEventListener("change", calculateBallistics);
});

document.querySelectorAll(".compare-zero").forEach(function (checkbox) {
  checkbox.addEventListener("change", calculateBallistics);
});

updateVelocityInputs();
updateZeroInputs();
calculateBallistics();
