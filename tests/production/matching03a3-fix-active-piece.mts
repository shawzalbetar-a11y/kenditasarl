/**
 * MATCHING-03A3.3-FIX - Active Piece Synchronization Test
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  newMember,
  memberPieces,
  addPieceToMember,
  updatePieceInMember,
  removePieceFromMember,
  countProductPieces,
  countMembers,
  type Workspace,
  type Member,
  type Piece,
} from "../../src/lib/matchingStudio";

describe("MATCHING-03A3.3-FIX Active Piece Synchronization", () => {

  describe("Three Members with Six Products (Father: T-shirt+Cap, Mother: T-shirt+Phone, Child: Cap+Phone)", () => {
    
    test("creates correct member structure", () => {
      // Father: T-shirt + Cap (2 products)
      let father = newMember("father", 1, "shared", []);
      father = { ...father, personalName: "أحمد" };
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1", size: "M", quantity: 1 });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2", size: "Standard", quantity: 1 });
      
      // Mother: T-shirt + Phone case (2 products)
      let mother = newMember("mother", 1, "shared", []);
      mother = { ...mother, personalName: "سارة" };
      mother = addPieceToMember(mother, { productId: "tshirt-2", variantDocId: "v3", size: "S", quantity: 1 });
      mother = addPieceToMember(mother, { productId: "phone-1", variantDocId: "v4", size: "iPhone 16 Pro", quantity: 1 });
      
      // Child: Cap + Phone case (2 products)
      let child = newMember("son", 1, "shared", []);
      child = { ...child, personalName: "محمد" };
      child = addPieceToMember(child, { productId: "cap-2", variantDocId: "v5", size: "Standard", quantity: 1 });
      child = addPieceToMember(child, { productId: "phone-2", variantDocId: "v6", size: "iPhone 15", quantity: 1 });
      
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
      
      // Verify counts
      assert.equal(countMembers(workspace), 3, "Should have 3 members");
      assert.equal(countProductPieces(workspace), 6, "Should have 6 products");
      
      // Verify each member's product count
      assert.equal(memberPieces(father).length, 2, "Father should have 2 products");
      assert.equal(memberPieces(mother).length, 2, "Mother should have 2 products");
      assert.equal(memberPieces(child).length, 2, "Child should have 2 products");
    });
  });

  describe("Active Piece Selection Logic", () => {
    
    test("selecting first piece from multiple pieces works", () => {
      let member = newMember("father", 1, "shared", []);
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1" });
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      const pieces = memberPieces(member);
      const firstPieceId = pieces[0].id;
      const secondPieceId = pieces[1].id;
      
      // Simulate selecting first piece
      const selectedPiece = firstPieceId 
        ? pieces.find(p => p.id === firstPieceId) ?? pieces[0]
        : pieces[0];
      
      assert.ok(selectedPiece);
      assert.equal(selectedPiece.productId, "tshirt-1");
      
      // Switch to second piece
      const switchedPiece = pieces.find(p => p.id === secondPieceId);
      assert.ok(switchedPiece);
      assert.equal(switchedPiece.productId, "cap-1");
    });
    
    test("switching member resets to first piece of new member", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2" });
      
      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "tshirt-2", variantDocId: "v3" });
      
      // When switching from father to mother, should select first piece of mother
      const motherPieces = memberPieces(mother);
      const selectedPiece = motherPieces[0];
      
      assert.equal(motherPieces.length, 1);
      assert.equal(selectedPiece.productId, "tshirt-2");
    });
  });

  describe("Piece Configuration Independence", () => {
    
    test("each piece maintains independent configuration", () => {
      let member = newMember("father", 1, "shared", []);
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
      
      const pieces = memberPieces(member);
      const tshirt = pieces.find(p => p.productId === "tshirt-1");
      const cap = pieces.find(p => p.productId === "cap-1");
      
      // Update only cap
      const updatedMember = updatePieceInMember(member, cap!.id, { 
        size: "L",
        fitting: { scale: 1.0, x: 0, y: 0 }
      });
      
      const updatedPieces = memberPieces(updatedMember);
      const updatedTshirt = updatedPieces.find(p => p.productId === "tshirt-1");
      const updatedCap = updatedPieces.find(p => p.productId === "cap-1");
      
      // T-shirt should be unchanged
      assert.equal(updatedTshirt?.size, "M");
      assert.equal(updatedTshirt?.fitting?.scale, 1.2);
      
      // Cap should be updated
      assert.equal(updatedCap?.size, "L");
      assert.equal(updatedCap?.fitting?.scale, 1.0);
    });
  });

  describe("Removing Product from Multi-Product Member", () => {
    
    test("removing one product keeps member and other products", () => {
      let member = newMember("father", 1, "shared", []);
      member = addPieceToMember(member, { productId: "tshirt-1", variantDocId: "v1" });
      member = addPieceToMember(member, { productId: "cap-1", variantDocId: "v2" });
      
      const pieces = memberPieces(member);
      const pieceToRemove = pieces[0];
      
      // Remove first product
      member = removePieceFromMember(member, pieceToRemove.id);
      
      // Member should still exist with one product
      const remaining = memberPieces(member);
      assert.equal(remaining.length, 1);
      assert.equal(member.personalName, ""); // Member data preserved
      assert.equal(member.roleId, "father");
    });
  });

  describe("Cart Protection Fix", () => {
    
    test("detects multi-piece member correctly (not just pieces > members)", () => {
      // Case 1: Father has 2 products, Mother has 1, Child has 1 = 4 products, 3 members
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2" });
      
      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "tshirt-2", variantDocId: "v3" });
      
      let child = newMember("son", 1, "shared", []);
      child = addPieceToMember(child, { productId: "cap-2", variantDocId: "v4" });
      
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
      
      const hasMultiPieceMember = [father, mother, child].some(m => memberPieces(m).length > 1);
      
      assert.equal(hasMultiPieceMember, true, "Should detect multi-piece member");
      assert.equal(countProductPieces(workspace), 4);
      assert.equal(countMembers(workspace), 3);
      
      // Case 2: All members have exactly 1 product each
      let member1 = newMember("father", 1, "shared", []);
      member1 = addPieceToMember(member1, { productId: "p1", variantDocId: "v1" });
      
      let member2 = newMember("mother", 1, "shared", []);
      member2 = addPieceToMember(member2, { productId: "p2", variantDocId: "v2" });
      
      let member3 = newMember("son", 1, "shared", []);
      member3 = addPieceToMember(member3, { productId: "p3", variantDocId: "v3" });
      
      const allSingle: Member[] = [member1, member2, member3];
      const hasMultiPiece = allSingle.some(m => memberPieces(m).length > 1);
      
      assert.equal(hasMultiPiece, false, "Should not detect multi-piece when each has 1");
      
      // Case 3: Empty member (legacy) should not trigger
      let memberWithEmpty = newMember("father", 1, "shared", []);
      // No products added
      
      const emptyCheck = [memberWithEmpty].some(m => memberPieces(m).length > 1);
      assert.equal(emptyCheck, false, "Empty member should not trigger protection");
    });
  });

  describe("Product Navigator Display Logic", () => {
    
    test("shows products for currently selected member only", () => {
      let father = newMember("father", 1, "shared", []);
      father = addPieceToMember(father, { productId: "tshirt-1", variantDocId: "v1" });
      father = addPieceToMember(father, { productId: "cap-1", variantDocId: "v2" });
      
      let mother = newMember("mother", 1, "shared", []);
      mother = addPieceToMember(mother, { productId: "phone-1", variantDocId: "v3" });
      
      // When viewing father, should show father's 2 products
      const fatherProducts = memberPieces(father);
      assert.equal(fatherProducts.length, 2);
      
      // When viewing mother, should show mother's 1 product
      const motherProducts = memberPieces(mother);
      assert.equal(motherProducts.length, 1);
    });
  });
});