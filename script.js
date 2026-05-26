let trajectoryChart = null;

const velocityModeSelect = document.getElementById("velocityMode");
const knownVelocitySection = document.getElementById("knownVelocitySection");
const estimatedVelocitySection = document.getElementById("estimatedVelocitySection");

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

velocityModeSelect.addEventListener("change", updateVelocityInputs);
updateVelocityInputs();

document
  .getElementById("calculate")
  .addEventListener("click", function () {
    const velocityResult = getVelocity();
    const velocity = velocityResult.velocity;

    document.getElementById("velocityNote").textContent = velocityResult.note;

    const weight = Number(document.getElementById("weight").value);
    const hob = Number(document.getElementById("hob").value);
    const zero = Number(document.getElementById("zero").value);
    const vitalZone = Number(document.getElementById("vitalZone").value);

    const g = 32.174;
    const hobFeet = hob / 12;
    const zeroFeet = zero * 3;

    const theta =
      (hobFeet + (g * zeroFeet ** 2) / (2 * velocity ** 2)) / zeroFeet;

    const distances = [0, 10, 25, 36, 50, 75, 100, 150, 200, 250, 300, 350, 400, 450, 500];
    const table = document.getElementById("trajectoryTable");

    table.innerHTML = "";

    const chartPath = [];
    const chartVelocity = [];
    let fps2500Distance = null;

    distances.forEach(function (yards) {
      const x = yards * 3;

      const yFeet =
        x * theta - (g * x ** 2) / (2 * velocity ** 2) - hobFeet;

      const pathInches = yFeet * 12;

      // Simple velocity loss model for now.
      const velocityLossPerYard = 2.3;
      const currentVelocity = velocity - (yards * velocityLossPerYard);

      if (fps2500Distance === null && currentVelocity <= 2500) {
        fps2500Distance = yards;
      }

      chartPath.push({ x: yards, y: pathInches });
      chartVelocity.push({ x: yards, y: currentVelocity });

      const energy =
        (weight * currentVelocity ** 2) / 450240;

      const rowClass = yards === zero ? "zero-row" : "";

      const row = `
        <tr class="${rowClass}">
          <td>${yards}</td>
          <td>${pathInches.toFixed(2)}</td>
          <td>${currentVelocity.toFixed(0)}</td>
          <td>${energy.toFixed(0)}</td>
        </tr>
      `;

      table.innerHTML += row;
    });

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


    const yValues = chartPath.map(point => point.y);
    const yMin = Math.min(...yValues);
    const yMax = Math.max(...yValues);

    const velocityMarker = fps2500Distance !== null
      ? [
          { x: fps2500Distance, y: yMin },
          { x: fps2500Distance, y: yMax }
        ]
      : [];

    const ctx = document.getElementById("trajectoryChart");

    if (trajectoryChart !== null) {
      trajectoryChart.destroy();
    }

    trajectoryChart = new Chart(ctx, {
      type: "line",
      data: {
        datasets: [
          {
            label: "Line of Sight / Zero Line",
            data: [
              { x: 0, y: 0 },
              { x: 500, y: 0 }
            ],
            borderColor: "rgba(48, 159, 229, 0.8)",
            borderWidth: 3,
            pointRadius: 0,
            yAxisID: "y"
          },
          {
            label: "Projectile Path (in)",
            data: chartPath,
            borderColor: "rgba(255, 137, 12, 0.8)",
            borderWidth: 3,
            tension: 0.35,
            pointRadius: 3,
            yAxisID: "y"
          },
          {
            label: "Velocity (fps)",
            data: chartVelocity,
            borderColor: "rgba(255, 5, 5, 0.8)",
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3,
            yAxisID: "y1"
          },
          {
            label: "2500 FPS Threshold",
            data: velocityMarker,
            borderColor: "rgba(0,180,0,0.8)",
            borderWidth: 2,
            pointRadius: 0,
            yAxisID: "y"
          },
          {
            label: "Zero Intersections",
            data: zeroPoints,
            type: "scatter",
            backgroundColor: "rgba(0,180,0,0.9)",
            borderColor: "rgba(0,120,0,1)",
            pointRadius: 8,
            pointHoverRadius: 10,
            yAxisID: "y"
          }
        ]
      },
      options: {
        responsive: true,
        parsing: false,
        scales: {
          x: {
            type: "linear",
            min: 0,
            max: 500,
            title: {
              display: true,
              text: "Distance (yards)"
            },
            ticks: {
              stepSize: 50
            }
          },
          y: {
            title: {
              display: true,
              text: "Path (inches)"
            }
          },
          y1: {
            position: "right",
            title: {
              display: true,
              text: "Velocity (fps)"
            },
            grid: {
              drawOnChartArea: false
            }
          }
        }
      }
    });
  });
