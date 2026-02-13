from manim import *
import numpy as np


class CubeSliceByAIJ(ThreeDScene):
    def construct(self):
        self.set_camera_orientation(phi=65 * DEGREES, theta=-45 * DEGREES, zoom=1.05)

        # 1) 透明立方体与顶点标注
        cube = Cube(side_length=2)
        cube.set_stroke(WHITE, width=2)
        cube.set_fill(BLUE_E, opacity=0.12)

        verts = {
            "A": np.array([-1, -1, -1]),
            "B": np.array([1, -1, -1]),
            "C": np.array([1, 1, -1]),
            "D": np.array([-1, 1, -1]),
            "E": np.array([-1, -1, 1]),
            "F": np.array([1, -1, 1]),
            "G": np.array([1, 1, 1]),
            "H": np.array([-1, 1, 1]),
        }

        vertex_dots = VGroup(*[Dot3D(point=p, radius=0.035, color=WHITE) for p in verts.values()])

        label_offsets = {
            "A": np.array([-0.16, -0.16, -0.10]),
            "B": np.array([0.16, -0.16, -0.10]),
            "C": np.array([0.16, 0.16, -0.10]),
            "D": np.array([-0.16, 0.16, -0.10]),
            "E": np.array([-0.16, -0.16, 0.10]),
            "F": np.array([0.16, -0.16, 0.10]),
            "G": np.array([0.16, 0.16, 0.10]),
            "H": np.array([-0.16, 0.16, 0.10]),
        }
        labels = VGroup()
        for name, p in verts.items():
            t = MathTex(name, color=WHITE).scale(0.55).move_to(p + label_offsets[name])
            self.add_fixed_orientation_mobjects(t)
            labels.add(t)

        self.play(Create(cube), run_time=1.8)
        self.play(FadeIn(vertex_dots), FadeIn(labels), run_time=1.6)
        self.wait(0.6)

        # 2) 过 A、I(BF中点)、J(DH中点) 定义切面
        I = (verts["B"] + verts["F"]) / 2
        J = (verts["D"] + verts["H"]) / 2

        mid_dots = VGroup(
            Dot3D(point=I, radius=0.04, color=YELLOW),
            Dot3D(point=J, radius=0.04, color=YELLOW),
        )

        I_label = MathTex("I", color=YELLOW).scale(0.6).move_to(I + np.array([0.18, -0.02, 0.00]))
        J_label = MathTex("J", color=YELLOW).scale(0.6).move_to(J + np.array([-0.18, 0.02, 0.00]))
        self.add_fixed_orientation_mobjects(I_label, J_label)

        helper_lines = VGroup(
            Line3D(verts["A"], I, color=YELLOW_A, thickness=0.012),
            Line3D(I, J, color=YELLOW_A, thickness=0.012),
            Line3D(J, verts["A"], color=YELLOW_A, thickness=0.012),
        )

        self.play(FadeIn(mid_dots), FadeIn(I_label), FadeIn(J_label), run_time=1.0)
        self.play(Create(helper_lines), run_time=1.0)
        self.wait(0.4)

        # 3) 只高亮显示切面 (A-I-G-J)
        section = Polygon(
            verts["A"],
            I,
            verts["G"],
            J,
            color=ORANGE,
            fill_color=ORANGE,
            fill_opacity=0.72,
            stroke_width=3,
            shade_in_3d=True,
        )

        self.play(FadeIn(section), run_time=1.2)
        self.begin_ambient_camera_rotation(rate=0.16)
        self.wait(2.4)
        self.stop_ambient_camera_rotation()
        self.wait(0.6)
