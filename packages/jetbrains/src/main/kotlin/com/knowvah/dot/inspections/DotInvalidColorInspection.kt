// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.DotModel

/** The check `invalid-color`, registered in `plugin.xml` as `DotInvalidColor`. The rule is in `DotChecks.kt`. */
class DotInvalidColorInspection : DotInspection() {
    override fun findings(model: DotModel): List<DotFinding> = invalidColorFindings(model)
}
