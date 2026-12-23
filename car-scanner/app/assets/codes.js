// Plain-English names for common generic (all-makes) codes.
// A code that isn't here is shown as "look this one up" - never guessed.
(function (root) {
  const CODES = {
    P0010: 'Intake cam actuator circuit, bank 1', P0011: 'Intake cam timing too advanced, bank 1',
    P0016: 'Crank and cam out of sync, bank 1 sensor A', P0030: 'O2 sensor heater circuit, bank 1 sensor 1',
    P0101: 'Air flow (MAF) sensor reading out of range', P0102: 'Air flow (MAF) sensor signal low', P0103: 'Air flow (MAF) sensor signal high',
    P0106: 'Manifold pressure sensor out of range', P0107: 'Manifold pressure sensor signal low', P0108: 'Manifold pressure sensor signal high',
    P0112: 'Intake air temp sensor signal low', P0113: 'Intake air temp sensor signal high',
    P0116: 'Coolant temp sensor out of range', P0117: 'Coolant temp sensor signal low', P0118: 'Coolant temp sensor signal high',
    P0121: 'Throttle position sensor out of range', P0122: 'Throttle position sensor signal low', P0123: 'Throttle position sensor signal high',
    P0125: 'Coolant too cool for normal fuel control', P0128: 'Coolant stays below thermostat temperature',
    P0131: 'O2 sensor voltage low, bank 1 sensor 1', P0133: 'O2 sensor slow, bank 1 sensor 1', P0135: 'O2 sensor heater, bank 1 sensor 1',
    P0137: 'O2 sensor voltage low, bank 1 sensor 2', P0138: 'O2 sensor voltage high, bank 1 sensor 2', P0141: 'O2 sensor heater, bank 1 sensor 2',
    P0155: 'O2 sensor heater, bank 2 sensor 1', P0161: 'O2 sensor heater, bank 2 sensor 2',
    P0171: 'Running lean (too much air or too little fuel), bank 1', P0172: 'Running rich (too much fuel), bank 1',
    P0174: 'Running lean (too much air or too little fuel), bank 2', P0175: 'Running rich (too much fuel), bank 2',
    P0201: 'Injector circuit, cylinder 1', P0202: 'Injector circuit, cylinder 2', P0203: 'Injector circuit, cylinder 3', P0204: 'Injector circuit, cylinder 4',
    P0217: 'Engine overheating', P0300: 'Misfire on random or multiple cylinders',
    P0301: 'Misfire, cylinder 1', P0302: 'Misfire, cylinder 2', P0303: 'Misfire, cylinder 3', P0304: 'Misfire, cylinder 4',
    P0305: 'Misfire, cylinder 5', P0306: 'Misfire, cylinder 6', P0307: 'Misfire, cylinder 7', P0308: 'Misfire, cylinder 8',
    P0325: 'Knock sensor 1 circuit', P0335: 'Crankshaft position sensor circuit', P0340: 'Camshaft position sensor circuit, bank 1',
    P0401: 'EGR flow too low', P0402: 'EGR flow too high', P0411: 'Secondary air injection flow wrong',
    P0420: 'Catalytic converter efficiency low, bank 1', P0430: 'Catalytic converter efficiency low, bank 2',
    P0440: 'EVAP (fuel vapor) system fault', P0441: 'EVAP purge flow wrong', P0442: 'Small EVAP (fuel vapor) leak',
    P0443: 'EVAP purge valve circuit', P0446: 'EVAP vent control circuit', P0455: 'Large EVAP leak (check the gas cap first)',
    P0456: 'Very small EVAP leak', P0457: 'EVAP leak, gas cap loose or off',
    P0480: 'Cooling fan 1 control circuit', P0481: 'Cooling fan 2 control circuit',
    P0500: 'Vehicle speed sensor A', P0505: 'Idle control system', P0506: 'Idle speed too low', P0507: 'Idle speed too high',
    P0562: 'System voltage low', P0563: 'System voltage high', P0601: 'Engine computer memory checksum error', P0606: 'Engine computer processor fault',
    P0700: 'Transmission fault stored in the transmission computer', P0715: 'Transmission input speed sensor circuit',
    P0720: 'Transmission output speed sensor circuit', P0740: 'Torque converter clutch circuit', P0741: 'Torque converter clutch stuck off or slipping',
    U0100: 'Lost communication with the engine computer', U0101: 'Lost communication with the transmission computer', U0121: 'Lost communication with the ABS computer'
  };
  const describe = (code) => CODES[code] ||
    ((/^P[13]/.test(code) || /^[CBU][12]/.test(code))
      ? 'Usually specific to the manufacturer. Look it up with your make and model.'
      : 'Not in this app\'s list. Look up the code with your make and model.');
  if (typeof module !== 'undefined') module.exports = { describe }; else root.describeCode = describe;
})(this);
