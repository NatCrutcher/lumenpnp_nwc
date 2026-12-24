// Print calibration coupons. Procedure: docs/3D-Print-Fit.md
// Render one part per STL, for example:
//   openscad -D 'part="ladder_xy"' -o ladder_xy.stl print_cal.scad

part = "dims"; // [dims, ladder_xy, ladder_z]

/* [Dovetail: match these to the real joint] */
neck  = 6;     // width at the narrow opening
depth = 3;     // tongue height
angle = 60;    // flank angle from the base plane, degrees
slide = 12;    // engaged length

/* [Ladder] */
clearances = [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35]; // per flank, normal to it
pitch  = 14;
backing = 6;   // material behind the slots

/* [Details] */
foot = 0.4;    // elephant-foot relief: height and inset of the first layers
floor_gap = 0.3; // extra slot depth, so that only the flanks locate
eps = 0.01;
$fn = 32;

wide = neck + 2 * depth / tan(angle);

// Extrude upward with the first layers inset, so elephant foot cannot touch a gauge.
module prism(h) {
  linear_extrude(foot + eps) offset(delta = -foot) children();
  translate([0, 0, foot]) linear_extrude(h - foot) children();
}

module label(s, size = 4) {
  text(s, size = size, font = "DejaVu Sans:style=Bold", halign = "center", valign = "center");
}

// ---- Dimension plate: long and short, external and internal, in X and Y ----
module dims_2d() {
  difference() {
    union() {
      square(60);
      translate([30, 60 - eps]) square([10, 10]); // external 10, X
      translate([60 - eps, 30]) square([10, 10]); // external 10, Y
    }
    translate([22, 22]) square(30);               // closed internal 30, X and Y
    translate([5, 5]) square(10);                 // closed internal 10, X and Y
    translate([30, -eps]) square([10, 12]);       // open internal 10, X
    translate([-eps, 30]) square([12, 10]);       // open internal 10, Y
  }
}

module dims() {
  difference() {
    prism(8) dims_2d();
    translate([0, 0, 7.4]) linear_extrude(1) {
      translate([35, 65]) label("X", 6);
      translate([65, 35]) label("Y", 6);
    }
  }
}

// ---- Dovetail ladder ----
// Mating plane at y = 0, tongue pointing to -y.
module tongue_2d() {
  polygon([[-neck/2, 1], [-neck/2, 0], [-wide/2, -depth],
           [wide/2, -depth], [neck/2, 0], [neck/2, 1]]);
}

module slot_2d(c) {
  offset(delta = c) tongue_2d();
  translate([-wide/2, -depth - c - floor_gap]) square([wide, floor_gap + c + eps]);
  for (s = [-1, 1]) translate([s * wide/2, -depth - c]) circle(r = 0.5); // corner relief
}

module ladder_2d() {
  n = len(clearances);
  difference() {
    translate([0, -depth - backing]) square([n * pitch, depth + backing]);
    for (i = [0 : n - 1]) translate([(i + 0.5) * pitch, 0]) slot_2d(clearances[i]);
  }
}

module gauge_2d() {
  intersection() { tongue_2d(); translate([-50, -50]) square([100, 50 + eps]); }
  translate([-6, 0]) square([12, 4]);
}

function tag(c) = str(c < 0.095 ? "0" : "", round(c * 100)); // hundredths of a mm

// Profile in the XY plane: flanks are vertical walls.
module ladder_xy() {
  difference() {
    prism(slide) ladder_2d();
    for (i = [0 : len(clearances) - 1])
      translate([(i + 0.5) * pitch, -depth - backing/2 - 0.7, slide - 0.6])
        linear_extrude(1) label(tag(clearances[i]), 3.5);
  }
  translate([10, 12, 0]) prism(slide + 8) gauge_2d();
}

// Profile in the XZ plane: flanks are stair-stepped slopes.
module ladder_z() {
  difference() {
    translate([0, slide, depth + backing]) rotate([90, 0, 0]) linear_extrude(slide) ladder_2d();
    for (i = [0 : len(clearances) - 1])
      translate([(i + 0.5) * pitch, 0.6, backing/2 - 0.3]) rotate([90, 0, 0])
        linear_extrude(1) label(tag(clearances[i]), 3.5);
  }
  translate([10, slide + 6, 4]) rotate([-90, 0, 0]) linear_extrude(slide + 8) gauge_2d();
}

if (part == "dims") dims();
else if (part == "ladder_xy") ladder_xy();
else if (part == "ladder_z") ladder_z();
else assert(false, "unknown part");
