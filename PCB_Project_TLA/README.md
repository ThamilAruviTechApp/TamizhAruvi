# PCB Project TLA

This folder contains the PCB design files for the Tamizh Aruvi hardware project. It includes the schematic, PCB layout, board constraints, BOM data, and generated manufacturing outputs used to produce or review the board.

## Project purpose

The PCB design is intended for the Tamizh Aruvi control system and supports the electrical connections required for the stage automation hardware, lighting interfaces, and controller electronics.

## Folder structure

```text
PCB_Project_TLA/
├── MAIN.SchDoc                  # Main schematic document
├── PCB_TLA.PcbDoc               # PCB layout / board design
├── PCB_Project_TLA.PrjPcb       # Main PCB project file
├── PCB_Project_TLA.PrjPcbStructure
│                               # Project structure / organization metadata
├── PCB_Project_TLA.BomDoc      # Bill of materials document
├── Constraints.xml             # PCB design rules and constraints
├── CAMtastic1.Cam              # CAM output configuration 1
├── CAMtastic2.Cam              # CAM output configuration 2
├── PCB_Images/                 #  visual references
├── Project Outputs for PCB_Project_TLA/
├── Schematics.pdf              # Exported schematic PDF
└── README.md                   # This file
```

## Project images

These images show the TLA PCB from different viewing angles and sides for quick visual review.

<div align="center">

![PCB Front 2D](PCB_Images/PCB_2D_Front.png)

![PCB Back 2D](PCB_Images/PCB_2D_Back.png)

![PCB Front 3D](PCB_Images/PCB_3D_Front.png)

![PCB Back 3D](PCB_Images/PCB_3D_Back.png)

</div>

### Output and reference files
- `PCB_Images/`  
  Contains exported visual references or screenshots of the board design.

- `Schematics.pdf`  
  PDF export of the schematic for easy documentation and review.

## Notes

- `Project Outputs for PCB_Project_TLA/` is typically a generated output folder and should be treated as manufacturing or validation output rather than the editable source design.
- The editable design files are the schematic, PCB document, project file, BOM document, and constraints file.
- If this project is opened in a PCB CAD environment, the main entry point is usually the `.PrjPcb` project file.

## Recommended workflow

1. Open `PCB_Project_TLA.PrjPcb` to work on the design.
2. Review the schematic in `MAIN.SchDoc` or `Schematics.pdf`.
3. Check the board layout in `PCB_TLA.PcbDoc`.
4. Validate rules and constraints in `Constraints.xml`.
5. Generate updated outputs in the `Project Outputs for PCB_Project_TLA/` folder when preparing manufacturing files.


