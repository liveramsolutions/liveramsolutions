let activeMultipliers = {};
let latestOutputText = "No calculation run yet.";

const formulas = {
  unit_conv: {
    inputs: [
      {
        id: "inches",
        label: "Length",
        placeholder: "e.g. 10",
        units: [
          { name: "Inches", mult: 1 },
          { name: "Feet", mult: 12 },
        ],
      },
    ],
    calculate: (vals) => {
      const rawInches = vals.inches;
      return (
        (rawInches * 25.4).toFixed(2) +
        " mm (" +
        (rawInches * 0.0254).toFixed(4) +
        " meters)"
      );
    },
  },
  vector_mech: {
    inputs: [
      {
        id: "force",
        label: "Total Force Magnitude",
        placeholder: "e.g. 100",
        units: [
          { name: "Newtons (N)", mult: 1 },
          { name: "Kilonewtons (kN)", mult: 1000 },
        ],
      },
      {
        id: "angle",
        label: "Angle (θ) from Horizontal",
        placeholder: "e.g. 30",
        units: [{ name: "Degrees", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      const rad = vals.angle * (Math.PI / 180);
      return `Fx = ${(vals.force * Math.cos(rad)).toFixed(2)} N | Fy = ${(vals.force * Math.sin(rad)).toFixed(2)} N`;
    },
  },
  stats: {
    inputs: [
      {
        id: "n1",
        label: "Value 1",
        placeholder: "e.g. 10",
        units: [{ name: "Raw Scalar", mult: 1 }],
      },
      {
        id: "n2",
        label: "Value 2",
        placeholder: "e.g. 15",
        units: [{ name: "Raw Scalar", mult: 1 }],
      },
      {
        id: "n3",
        label: "Value 3",
        placeholder: "e.g. 20",
        units: [{ name: "Raw Scalar", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      const arr = [vals.n1, vals.n2, vals.n3];
      const mean = arr.reduce((a, b) => a + b, 0) / 3;
      const variance =
        arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / 3;
      return `Mean = ${mean.toFixed(2)} | Variance = ${variance.toFixed(2)}`;
    },
  },
  stress: {
    inputs: [
      {
        id: "force",
        label: "Applied Force (F)",
        placeholder: "e.g. 5000",
        units: [
          { name: "Newtons (N)", mult: 1 },
          { name: "Kilonewtons (kN)", mult: 1000 },
        ],
      },
      {
        id: "area",
        label: "Cross-Sectional Area (A)",
        placeholder: "e.g. 0.002",
        units: [
          { name: "m²", mult: 1 },
          { name: "mm²", mult: 0.000001 },
        ],
      },
    ],
    calculate: (vals) => (vals.force / vals.area).toFixed(2) + " Pa",
  },
  hooke: {
    inputs: [
      {
        id: "k",
        label: "Spring Constant (k)",
        placeholder: "e.g. 2000",
        units: [
          { name: "N/m", mult: 1 },
          { name: "N/mm", mult: 1000 },
        ],
      },
      {
        id: "x",
        label: "Displacement/Extension (x)",
        placeholder: "e.g. 0.15",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) => (vals.k * vals.x).toFixed(2) + " N",
  },
  fos: {
    inputs: [
      {
        id: "strength",
        label: "Material Ultimate Strength",
        placeholder: "e.g. 250000000",
        units: [
          { name: "Pascal (Pa)", mult: 1 },
          { name: "MegaPascal (MPa)", mult: 1000000 },
        ],
      },
      {
        id: "stress",
        label: "Maximum Expected Stress",
        placeholder: "e.g. 100000000",
        units: [
          { name: "Pascal (Pa)", mult: 1 },
          { name: "MegaPascal (MPa)", mult: 1000000 },
        ],
      },
    ],
    calculate: (vals) =>
      (vals.strength / vals.stress).toFixed(2) + " (Safety Ratio)",
  },
  beam_bending: {
    inputs: [
      {
        id: "m",
        label: "Bending Moment (M)",
        placeholder: "e.g. 500",
        units: [
          { name: "N·m", mult: 1 },
          { name: "kN·m", mult: 1000 },
        ],
      },
      {
        id: "y",
        label: "Distance from Neutral Axis (y)",
        placeholder: "e.g. 0.05",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
      {
        id: "i",
        label: "Area Moment of Inertia (I)",
        placeholder: "e.g. 0.000004",
        units: [
          { name: "m⁴", mult: 1 },
          { name: "mm⁴", mult: 1e-12 },
        ],
      },
    ],
    calculate: (vals) => {
      if (vals.i === 0) return "Error: Inertia (I) cannot be zero";
      return ((vals.m * vals.y) / vals.i).toFixed(2) + " Pa";
    },
  },
  ohm: {
    inputs: [
      {
        id: "i",
        label: "Current (I)",
        placeholder: "e.g. 2.5",
        units: [
          { name: "Amps (A)", mult: 1 },
          { name: "milliAmps (mA)", mult: 0.001 },
        ],
      },
      {
        id: "r",
        label: "Resistance (R)",
        placeholder: "e.g. 12",
        units: [
          { name: "Ohms (Ω)", mult: 1 },
          { name: "KiloOhms (kΩ)", mult: 1000 },
        ],
      },
    ],
    calculate: (vals) => (vals.i * vals.r).toFixed(2) + " Volts",
  },
  power: {
    inputs: [
      {
        id: "v",
        label: "Voltage (V)",
        placeholder: "e.g. 120",
        units: [
          { name: "Volts (V)", mult: 1 },
          { name: "KiloVolts (kV)", mult: 1000 },
        ],
      },
      {
        id: "i",
        label: "Current (I)",
        placeholder: "e.g. 5",
        units: [
          { name: "Amps (A)", mult: 1 },
          { name: "milliAmps (mA)", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) => (vals.v * vals.i).toFixed(2) + " Watts",
  },
  kirchhoff: {
    inputs: [
      {
        id: "v_source",
        label: "Total Source Voltage",
        placeholder: "e.g. 24",
        units: [{ name: "Volts", mult: 1 }],
      },
      {
        id: "r1",
        label: "Resistor 1",
        placeholder: "e.g. 10",
        units: [
          { name: "Ω", mult: 1 },
          { name: "kΩ", mult: 1000 },
        ],
      },
      {
        id: "r2",
        label: "Resistor 2",
        placeholder: "e.g. 20",
        units: [
          { name: "Ω", mult: 1 },
          { name: "kΩ", mult: 1000 },
        ],
      },
      {
        id: "r3",
        label: "Resistor 3",
        placeholder: "e.g. 30",
        units: [
          { name: "Ω", mult: 1 },
          { name: "kΩ", mult: 1000 },
        ],
      },
    ],
    calculate: (vals) => {
      const totalR = vals.r1 + vals.r2 + vals.r3;
      if (totalR === 0) return "Error: Resistance cannot be zero";
      const current = vals.v_source / totalR;
      return `Loop Current = ${current.toFixed(3)} A | Drops: V1=${(current * vals.r1).toFixed(1)}V, V2=${(current * vals.r2).toFixed(1)}V, V3=${(current * vals.r3).toFixed(1)}V`;
    },
  },
  impedance: {
    inputs: [
      {
        id: "v_th",
        label: "Source/Thevenin Voltage",
        placeholder: "e.g. 10",
        units: [{ name: "Volts", mult: 1 }],
      },
      {
        id: "r_source",
        label: "Source Internal Resistance",
        placeholder: "e.g. 50",
        units: [{ name: "Ohms (Ω)", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      if (vals.r_source === 0)
        return "Error: Source resistance cannot be zero";
      const p_max = Math.pow(vals.v_th, 2) / (4 * vals.r_source);
      return `For Max Power, Load R must = ${vals.r_source} Ω | Max Transferred Power = ${p_max.toFixed(2)} W`;
    },
  },
  reynolds: {
    inputs: [
      {
        id: "density",
        label: "Fluid Density (ρ)",
        placeholder: "e.g. 1000",
        units: [{ name: "kg/m³", mult: 1 }],
      },
      {
        id: "velocity",
        label: "Flow Velocity (v)",
        placeholder: "e.g. 2",
        units: [{ name: "m/s", mult: 1 }],
      },
      {
        id: "diameter",
        label: "Pipe Internal Diameter (D)",
        placeholder: "e.g. 0.05",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
      {
        id: "viscosity",
        label: "Dynamic Viscosity (μ)",
        placeholder: "e.g. 0.001",
        units: [{ name: "Pa·s", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      if (vals.viscosity === 0) return "Error: Viscosity cannot be zero";
      const re =
        (vals.density * vals.velocity * vals.diameter) / vals.viscosity;
      const type =
        re < 2300
          ? "Laminar Flow"
          : re > 4000
            ? "Turbulent Flow"
            : "Transient Flow";
      return `Re = ${re.toFixed(0)} (${type})`;
    },
  },
  bernoulli: {
    inputs: [
      {
        id: "height",
        label: "Fluid Height above outlet",
        placeholder: "e.g. 5",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) =>
      Math.sqrt(2 * 9.81 * vals.height).toFixed(2) + " m/s",
  },
  ideal_gas: {
    inputs: [
      {
        id: "n",
        label: "Gas Quantity (n)",
        placeholder: "e.g. 2",
        units: [{ name: "moles", mult: 1 }],
      },
      {
        id: "t",
        label: "Temperature (T)",
        placeholder: "e.g. 300",
        units: [{ name: "Kelvin", mult: 1 }],
      },
      {
        id: "v",
        label: "Container Volume (V)",
        placeholder: "e.g. 0.05",
        units: [
          { name: "m³", mult: 1 },
          { name: "Liters", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) => {
      if (vals.v === 0) return "Error: Volume cannot be zero";
      return ((vals.n * 8.314 * vals.t) / vals.v).toFixed(2) + " Pa";
    },
  },
   heat_cond: {
    inputs: [
      {
        id: "k",
        label: "Thermal Conductivity (k)",
        placeholder: "e.g. 0.04",
        units: [{ name: "W/m·K", mult: 1 }],
      },
      {
        id: "area",
        label: "Surface Area (A)",
        placeholder: "e.g. 15",
        units: [{ name: "m²", mult: 1 }],
      },
      {
        id: "temp_diff",
        label: "Temperature Diff (ΔT)",
        placeholder: "e.g. 20",
        units: [{ name: "K or °C", mult: 1 }],
      },
      {
        id: "thickness",
        label: "Material Thickness (d)",
        placeholder: "e.g. 0.1",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) => {
      if (vals.thickness === 0) return "Error: Thickness cannot be zero";
      return (
        ((vals.k * vals.area * vals.temp_diff) / vals.thickness).toFixed(2) +
        " Watts"
      );
    },
  },
  static_eq: {
    inputs: [
      {
        id: "f1",
        label: "Force 1 (F1)",
        placeholder: "e.g. 100",
        units: [{ name: "Newtons", mult: 1 }],
      },
      {
        id: "d1",
        label: "Lever Arm Distance 1 (d1)",
        placeholder: "e.g. 2",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) =>
      `To balance Moment (${vals.f1 * vals.d1} N·m), an opposite 1m lever arm needs: ${((vals.f1 * vals.d1) / 1).toFixed(2)} N`,
  },
  hyd_head: {
    inputs: [
      {
        id: "f",
        label: "Friction Factor (f)",
        placeholder: "e.g. 0.02",
        units: [{ name: "Scalar", mult: 1 }],
      },
      {
        id: "l",
        label: "Pipe Length (L)",
        placeholder: "e.g. 100",
        units: [{ name: "meters", mult: 1 }],
      },
      {
        id: "v",
        label: "Fluid Velocity (v)",
        placeholder: "e.g. 1.5",
        units: [{ name: "m/s", mult: 1 }],
      },
      {
        id: "d",
        label: "Pipe Diameter (D)",
        placeholder: "e.g. 0.1",
        units: [
          { name: "meters", mult: 1 },
          { name: "mm", mult: 0.001 },
        ],
      },
    ],
    calculate: (vals) => {
      if (vals.d === 0) return "Error: Diameter cannot be zero";
      const h_f =
        vals.f * (vals.l / vals.d) * (Math.pow(vals.v, 2) / (2 * 9.81));
      return `Head Loss (h_f) = ${h_f.toFixed(3)} meters of fluid`;
    },
  },
  soil_bearing: {
    inputs: [
      {
        id: "load",
        label: "Total Vertical Load (Q)",
        placeholder: "e.g. 450000",
        units: [
          { name: "Newtons (N)", mult: 1 },
          { name: "kN", mult: 1000 },
        ],
      },
      {
        id: "area",
        label: "Footing Contact Area (A)",
        placeholder: "e.g. 2.25",
        units: [{ name: "m²", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      if (vals.area === 0) return "Error: Area cannot be zero";
      return (vals.load / vals.area).toFixed(2) + " Pa";
    },
  },
  mass_balance: {
    inputs: [
      {
        id: "q1",
        label: "Flow Rate 1 (Q1)",
        placeholder: "e.g. 5",
        units: [{ name: "m³/s", mult: 1 }],
      },
      {
        id: "c1",
        label: "Concentration 1 (C1)",
        placeholder: "e.g. 80",
        units: [{ name: "mg/L", mult: 1 }],
      },
      {
        id: "q2",
        label: "Flow Rate 2 (Q2)",
        placeholder: "e.g. 2",
        units: [{ name: "m³/s", mult: 1 }],
      },
      {
        id: "c2",
        label: "Concentration 2 (C2)",
        placeholder: "e.g. 10",
        units: [{ name: "mg/L", mult: 1 }],
      },
    ],
    calculate: (vals) => {
      const q_out = vals.q1 + vals.q2;
      if (q_out === 0)
        return "Error: Total output flow rate cannot be zero";
      const c_out = (vals.q1 * vals.c1 + vals.q2 * vals.c2) / q_out;
      return `Combined Output Concentration = ${c_out.toFixed(2)} mg/L (Total Flow: ${q_out} m³/s)`;
    },
  },
};

function updateInputs() {
  const selected = document.getElementById("calcSelect").value;
  const container = document.getElementById("inputsContainer");
  container.innerHTML = "";
  activeMultipliers = {};

  formulas[selected].inputs.forEach((input) => {
    activeMultipliers[input.id] = input.units[0].mult;

    const row = document.createElement("div");
    row.className = "input-row group";

    let unitButtonsHTML = "";
    if (input.units && input.units.length > 1) {
      unitButtonsHTML = `<div class="unit-toggle-group">`;
      input.units.forEach((u, index) => {
        const activeClass = index === 0 ? "active" : "";
        unitButtonsHTML += `<button type="button" class="unit-btn ${activeClass}" onclick="setUnitMultiplier('${input.id}', ${u.mult}, this)">${u.name}</button>`;
      });
      unitButtonsHTML += `</div>`;
    } else if (input.units) {
      unitButtonsHTML = `<div style="font-size:0.8rem; color:#64748b; margin-top:2px;">Unit: ${input.units[0].name}</div>`;
    }

    row.innerHTML = `
      <label for="${input.id}">${input.label}</label>
      <input type="number" id="${input.id}" placeholder="${input.placeholder}" oninput="runCalculation()">
      ${unitButtonsHTML}
    `;
    container.appendChild(row);
  });

  document.getElementById("resultContainer").innerText =
    "Result: Enter variables above";
  latestOutputText = "Result: Enter variables above";
}

function setUnitMultiplier(inputId, multiplier, buttonElement) {
  activeMultipliers[inputId] = multiplier;

  const siblings = buttonElement.parentNode.querySelectorAll(".unit-btn");
  siblings.forEach((btn) => btn.classList.remove("active"));
  buttonElement.classList.add("active");

  runCalculation();
}

function runCalculation() {
  const selected = document.getElementById("calcSelect").value;
  const targetFormula = formulas[selected];
  const values = {};
  let allValid = true;

  targetFormula.inputs.forEach((input) => {
    const element = document.getElementById(input.id);
    const rawValue = parseFloat(element.value);
    if (isNaN(rawValue)) {
      allValid = false;
    } else {
      const baseMultiplier = activeMultipliers[input.id] || 1;
      values[input.id] = rawValue * baseMultiplier;
    }
  });

  const resultBox = document.getElementById("resultContainer");
  if (allValid) {
    const mathResult = targetFormula.calculate(values);
    latestOutputText = "Result: " + mathResult;
    resultBox.innerText = latestOutputText;
  } else {
    latestOutputText = "Result: Enter variables above";
    resultBox.innerText = latestOutputText;
  }
}

function clearInputs() {
  const selected = document.getElementById("calcSelect").value;
  formulas[selected].inputs.forEach((input) => {
    const element = document.getElementById(input.id);
    if (element) element.value = "";
  });
  document.getElementById("resultContainer").innerText =
    "Result: Enter variables above";
  latestOutputText = "Result: Enter variables above";
}

function exportToCSV() {
  const selected = document.getElementById("calcSelect").value;
  const targetFormula = formulas[selected];

  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent +=
    "Calculation Type,Variable Name,Entered Input Value,Calculated Base Value,Final Output Summary\r\n";

  targetFormula.inputs.forEach((input) => {
    const element = document.getElementById(input.id);
    const val = element ? element.value : "";
    const baseVal = val
      ? parseFloat(val) * (activeMultipliers[input.id] || 1)
      : "";
    csvContent += `"${selected}","${input.label}","${val}","${baseVal}",""\r\n`;
  });

  csvContent += `"","","","","${latestOutputText.replace(/"/g, '""')}"\r\n`;

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute(
    "download",
    `engineering_calculation_${selected}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

window.onload = updateInputs;

