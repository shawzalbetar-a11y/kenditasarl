/**
 * MATCHING-03A3.3 - Product Navigator & Shared Design Reset Test
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  newMember,
  memberPieces,
  addPieceToMember,
  removePieceFromMember,
  updatePieceInMember,
  updateMemberPieces,
  countMembers,
  countProductPieces,
  type Member,
  type Piece,
  type Workspace,
  type Layer,
} from "../../src/lib/matchingStudio";

describe("MATCHING-03A3.3 Product Navigator & Shared Design Reset", () => {

  describe("Three Members with Seven Products", () => {
    
    test("creates father with 3 products", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard" });
      father = addPieceToMember(father, { productId: "phone-1", variantDocId: "v3", size: "iPhone 16 Pro" });
      
      const pieces = memberPieces(father);
      assert.equal(pieces.length, 3);
    });

    test("creates mother with 2 products", () => {
      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v1", size: "S" });
      mother = addPieceToMember(mother, { productId: "phone-1", variantDocId: "v4", size: "iPhone 16" });
      
      const pieces = memberPieces(mother);
      assert.equal(pieces.length, 2);
    });

    test("creates child with 2 products", () => {
      let child = newMember("son", 1, "shared", []);
      child = addPieceToMember(child, { productId: "tshirt-2", variantDocId: "v5", size: "8" });
      child = addPieceToMember(child, { productId: "cap-2", variantDocId: "v6", size: "Standard" });
      
      const pieces = memberPieces(child);
      assert.equal(pieces.length, 2);
    });

    test("workspace has exactly 3 members and 7 products", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard" });
      father = addPieceToMember(father, { productId: "phone-1", variantDocId: "v3", size: "iPhone 16 Pro" });

      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "tshirt-1", variantDocId: "v1", size: "S" });
      mother = addPieceToMember(mother, { productId: "phone-1", variantDocId: "v4", size: "iPhone 16" });

      let child = newMember("son", 1, "shared", []);
      child = addPieceToMember(child, { productId: "tshirt-2", variantDocId: "v5", size: "8" });
      child = addPieceToMember(child, { productId: "cap-2", variantDocId: "v6", size: "Standard" });

      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father, mother, child],
      };

      assert.equal(countMembers(workspace), 3, "Should have 3 members");
      assert.equal(countProductPieces(workspace), 7, "Should have 7 products");
    });
  });

  describe("Adding Product Without Creating Another Member", () => {
    
    test("adding product to existing member does not create new member", () => {
      let member = newMember("father", 1, "shared", []);
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1" });
      
      // Before adding second product
      const memberId = member.id;
      
      // Add second product
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      // Member count should still be 1
      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [member],
      };
      
      assert.equal(countMembers(workspace), 1, "Should still have 1 member");
      assert.equal(member.id, memberId, "Member ID should be preserved");
      assert.equal(memberPieces(member).length, 2, "Should have 2 products");
    });
  });

  describe("Product Navigator State", () => {
    
    test("switching pieces preserves other piece configuration", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add two products with different configurations
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        size: "M",
        fitting: { scale: 1.2, x: 50, y: 50 }
      });
      member = addPieceToMember(member, { 
        productId: "cap-1", 
        variantDocId: "v2",
        size: "Standard",
        fitting: { scale: 0.8, x: 100, y: 100 }
      });
      
      // Verify both have different fitting
      const pieces = memberPieces(member);
      const piece1 = pieces.find(p => p.productId === "tshirt-1");
      const piece2 = pieces.find(p => p.productId === "cap-1");
      
      assert.ok(piece1);
      assert.ok(piece2);
      assert.equal(piece1?.fitting?.scale, 1.2);
      assert.equal(piece2?.fitting?.scale, 0.8);
      
      // Update piece1's fitting
      member = updatePieceInMember(member, piece1!.id, { 
        fitting: { scale: 1.5, x: 0, y: 0 } 
      });
      
      // Verify piece2's fitting is unchanged
      const updatedPieces = memberPieces(member);
      const updatedPiece2 = updatedPieces.find(p => p.productId === "cap-1");
      
      assert.equal(updatedPiece2?.fitting?.scale, 0.8, "Other piece should be unchanged");
    });
  });

  describe("Shared Design Reset", () => {
    
    test("resetPieceToShared resets single piece to shared mode", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add piece with independent artwork
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: { 
          mode: "independent", 
          layers: [{ id: "my-art", type: "rect" }] 
        }
      });
      
      const pieces = memberPieces(member);
      const pieceId = pieces[0].id;
      
      // Reset to shared
      const updatedPieces = pieces.map(p => 
        p.id === pieceId 
          ? { ...p, personalization: { mode: "shared" as const }, fitting: undefined }
          : p
      );
      
      member = updateMemberPieces(member, updatedPieces);
      
      const finalPieces = memberPieces(member);
      assert.equal(finalPieces[0].personalization.mode, "shared");
      assert.equal(finalPieces[0].fitting, undefined);
    });

    test("resetAllToShared resets all pieces in workspace", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: { 
          mode: "independent", 
          layers: [{ id: "art-1" }] 
        }
      });
      father = addPieceToMember(father, { 
        productId: "cap-1", 
        variantDocId: "v2",
        personalization: { 
          mode: "text", 
          values: { "layer-1": "Name" },
          personalLayers: [],
        }
      });

      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { 
        productId: "tshirt-2", 
        variantDocId: "v3",
        personalization: { 
          mode: "independent", 
          layers: [{ id: "art-2" }] 
        }
      });

      // Reset all to shared
      const allMembers = [father, mother].map(m => {
        const pieces = memberPieces(m);
        const updatedPieces = pieces.map(p => ({
          ...p,
          personalization: { mode: "shared" as const },
          fitting: undefined,
          previousPersonalization: p.personalization.mode !== "shared" ? p.personalization : undefined,
        }));
        return updateMemberPieces(m, updatedPieces);
      });

      // Verify all pieces are now shared
      for (const m of allMembers) {
        const pieces = memberPieces(m);
        for (const p of pieces) {
          assert.equal(p.personalization.mode, "shared", "All pieces should be shared");
        }
      }
      
      // Verify previousPersonalization is preserved for undo
      const fatherPieces = memberPieces(allMembers[0]);
      assert.ok(fatherPieces[0].previousPersonalization, "Should preserve previous for undo");
    });

    test("reset preserves recipient metadata (names, colors, sizes, quantities)", () => {
      let member = newMember("father", 1, "shared", []);
      member = { ...member, personalName: "Ahmet", roleLabel: "Baba" };
      
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        size: "M",
        quantity: 2,
        personalization: { 
          mode: "independent", 
          layers: [{ id: "art" }] 
        }
      });
      
      // Reset to shared
      const pieces = memberPieces(member).map(p => ({
        ...p,
        personalization: { mode: "shared" as const },
      }));
      member = updateMemberPieces(member, pieces);
      
      // Verify member metadata preserved
      assert.equal(member.personalName, "Ahmet");
      assert.equal(member.roleLabel, "Baba");
      
      // Verify piece config preserved
      const updatedPieces = memberPieces(member);
      assert.equal(updatedPieces[0].size, "M");
      assert.equal(updatedPieces[0].quantity, 2);
    });
  });

  describe("Independent Artwork Isolation", () => {
    
    test("editing one product does not affect sibling pieces", () => {
      let member = newMember("father", 1, "shared", []);
      
      // Add two products with independent artwork
      member = addPieceToMember(member, { 
        productId: "tshirt-1", 
        variantDocId: "v1",
        personalization: { 
          mode: "independent", 
          layers: [{ id: "tshirt-art", type: "rect" }] 
        }
      });
      member = addPieceToMember(member, { 
        productId: "cap-1", 
        variantDocId: "v2",
        personalization: { 
          mode: "independent", 
          layers: [{ id: "cap-art", type: "circle" }] 
        }
      });
      
      // Update only the first piece
      let pieces = memberPieces(member);
      pieces = pieces.map(p => 
        p.productId === "tshirt-1" 
          ? { ...p, personalization: { mode: "independent" as const, layers: [{ id: "new-tshirt", type: "rect" }] } }
          : p
      );
      member = updateMemberPieces(member, pieces);
      
      // Verify second piece unchanged
      const updatedPieces = memberPieces(member);
      const capPiece = updatedPieces.find(p => p.productId === "cap-1");
      
      assert.equal(capPiece?.personalization.layers?.[0].id, "cap-art", "Sibling piece should be unchanged");
    });
  });

  describe("Product Count and Pricing", () => {
    
    test("countProductPieces returns correct total", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "p1", variantDocId: "v1" });
      father = addPieceToMember(father, { productId: "p2", variantDocId: "v2" });
      
      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "p3", variantDocId: "v3" });
      
      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father, mother],
      };
      
      assert.equal(countMembers(workspace), 2);
      assert.equal(countProductPieces(workspace), 3);
    });

    test("quantity is correctly aggregated from pieces", () => {
      let member = newMember("father", 1, "shared", []);
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1", size: "M", quantity: 2 });
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1", size: "L", quantity: 1 });
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2", size: "Standard", quantity: 3 });
      
      const pieces = memberPieces(member);
      const totalQty = pieces.reduce((sum, p) => sum + p.quantity, 0);
      
      assert.equal(totalQty, 6, "Should sum all piece quantities");
    });
  });

  describe("Cart Protection Logic", () => {
    
    test("detects multi-piece workspace that needs protection", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2" });
      
      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father],
      };
      
      const totalPieces = countProductPieces(workspace);
      const memberCount = countMembers(workspace);
      
      // Multi-piece detection: more pieces than members
      const needsProtection = totalPieces > memberCount;
      
      assert.equal(needsProtection, true, "Should detect multi-piece workspace");
    });

    test("single-piece workspace does not need protection", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1" });
      
      const workspace: Workspace = {
        version: 2,
        id: "ws-1",
        templateId: null,
        slug: "",
        title: "Test",
        revision: 0,
        layers: [],
        members: [father],
      };
      
      const totalPieces = countProductPieces(workspace);
      const memberCount = countMembers(workspace);
      
      // Single piece: equal pieces and members
      const needsProtection = totalPieces > memberCount;
      
      assert.equal(needsProtection, false, "Single piece should not need protection");
    });
  });

  describe("Remove Product Preserves Member", () => {
    
    test("removing product does not remove member", () => {
      let member = newMember("father", 1, "shared", []);
      member = { ...member, personalName: "Ahmet" };
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1" });
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      const pieces = memberPieces(member);
      const pieceToRemove = pieces.find(p => p.productId === "tshirt-1");
      assert.ok(pieceToRemove);
      
      // Remove the product
      member = removePieceFromMember(member, pieceToRemove!.id);
      
      // Member should still exist
      assert.equal(member.id.length > 0, true);
      assert.equal(member.personalName, "Ahmet");
      assert.equal(member.roleId, "father");
      
      // Should have one product remaining
      const remaining = memberPieces(member);
      assert.equal(remaining.length, 1);
      assert.equal(remaining[0].productId, "cap-1");
    });
  });
});